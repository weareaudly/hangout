import {Hono} from 'hono';
import {validator} from 'hono/validator';

import type {FeedbackSubmission} from '../../lib/types';
import {communityGet} from '../../platform/api';
import {platformProblem, problem, requireMember, withDb, withViewer} from '../../platform/guards';

const PAGE_SIZE = 20;
const select = {
  id: true,
  hostProfileIds: true,
  title: true,
  workUrl: true,
  brief: true,
  packageKey: true,
  paymentStatus: true,
  reviewStatus: true,
  createdAt: true,
  updatedAt: true,
} as const;

const pageQuery = validator('query', value => ({
  before: typeof value.before === 'string' ? value.before : undefined,
}));

const submissionBody = validator('json', (value, c) => {
  const v = (value ?? {}) as Record<string, unknown>;
  const title = typeof v.title === 'string' ? v.title.trim() : '';
  const workUrl = typeof v.workUrl === 'string' ? v.workUrl.trim() : '';
  const brief = typeof v.brief === 'string' ? v.brief.trim() : '';
  const hostProfileIds = Array.isArray(v.hostProfileIds)
    ? [...new Set(v.hostProfileIds.filter(id => Number.isSafeInteger(id) && id > 0) as number[])]
    : [];
  if (title.length < 1 || title.length > 160) {
    return c.json(problem('invalid_feedback_submission', 'Give the work a title between 1 and 160 characters.'), 422);
  }
  if (brief.length < 20 || brief.length > 4000) {
    return c.json(problem('invalid_feedback_submission', 'The review brief needs 20 to 4000 characters.'), 422);
  }
  if (hostProfileIds.length < 1 || hostProfileIds.length > 3) {
    return c.json(problem('invalid_feedback_submission', 'Choose between 1 and 3 hosts for feedback.'), 422);
  }
  try {
    if (new URL(workUrl).protocol !== 'https:') throw new Error('unsafe');
  } catch {
    return c.json(problem('invalid_feedback_submission', 'Work link must be an https:// link.'), 422);
  }
  return {title, workUrl: workUrl.slice(0, 1000), brief, packageKey: 'standard', hostProfileIds};
});

type FeedbackRow = {
  id: number; hostProfileIds: number[]; title: string; workUrl: string; brief: string; packageKey: string;
  paymentStatus: string; reviewStatus: string; createdAt: Date; updatedAt: Date;
};

const toSubmission = (row: FeedbackRow): FeedbackSubmission => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

const cursorOf = (value: string | undefined) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
};

export const feedbackRoutes = new Hono()
  .get('/', pageQuery, withViewer, requireMember, withDb, async c => {
    const cursor = cursorOf(c.req.valid('query').before);
    const rows = await c.var.db.feedbackSubmission.findMany({
      select,
      where: {
        profileId: c.var.viewer.profileId!,
        ...(cursor ? {id: {lt: cursor}} : {}),
      },
      orderBy: {id: 'desc'},
      take: PAGE_SIZE + 1,
    });
    const submissions = rows.slice(0, PAGE_SIZE).map(toSubmission);
    return c.json({submissions, nextBefore: rows.length > PAGE_SIZE ? submissions.at(-1)!.id : null});
  })
  .post('/', submissionBody, withViewer, requireMember, withDb, async c => {
    const input = c.req.valid('json');
    let adminIds: Set<number>;
    try {
      const raw = await communityGet<{data?: Record<string, unknown>[]}>(c.req.url, '/team/members/list?type=community&limit=100');
      adminIds = new Set((raw?.data ?? []).filter(member => /admin/i.test(String((member.role as {name?: unknown} | null)?.name ?? ''))).map(member => Number(member.id)).filter(id => Number.isSafeInteger(id) && id > 0));
    } catch (err) {
      const {status, body} = platformProblem(err);
      return c.json(body, status);
    }
    if (input.hostProfileIds.some(id => !adminIds.has(id))) {
      return c.json(problem('invalid_feedback_submission', 'Choose hosts with admin status.'), 422);
    }
    const row = await c.var.db.feedbackSubmission.create({
      data: {profileId: c.var.viewer.profileId!, ...input},
      select,
    });
    return c.json({submission: toSubmission(row)}, 201);
  });
