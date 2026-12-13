import {Hono} from 'hono';
import {validator} from 'hono/validator';

import type {FeedbackSubmission} from '../../lib/types';
import {Prisma} from '../../generated/prisma/client';
import {communityGet} from '../../platform/api';
import {platformProblem, problem, requireMember, withDb, withViewer} from '../../platform/guards';

const PAGE_SIZE = 20;

/*
 * `host_profile_ids` is an `int4[]` column. `@prisma/adapter-ppg` 7.10 neither
 * parses it on read (it returns the raw `"{1,2}"` text, and Prisma's `.map`
 * then throws) nor serializes it on write (it sends `"1,2"`). So every query
 * that touches the column is raw SQL that moves the array as text
 * (`'{1,2}'::int4[]` in, `array_to_string(...)` out). Every other column is
 * read the same way so one row shape serves both routes.
 */
const COLUMNS = Prisma.sql`id, array_to_string(host_profile_ids, ',') AS host_ids, title, work_url, brief,
  package_key, payment_status, review_status, created_at, updated_at`;

type FeedbackRow = {
  id: number; host_ids: string | null; title: string; work_url: string; brief: string; package_key: string;
  payment_status: string; review_status: string; created_at: Date | string; updated_at: Date | string;
};

const iso = (value: Date | string) => new Date(value).toISOString();

const toSubmission = (row: FeedbackRow): FeedbackSubmission => ({
  id: Number(row.id),
  hostProfileIds: (row.host_ids ?? '').split(',').map(Number).filter(id => Number.isSafeInteger(id) && id > 0),
  title: row.title,
  workUrl: row.work_url,
  brief: row.brief,
  packageKey: row.package_key,
  paymentStatus: row.payment_status,
  reviewStatus: row.review_status,
  createdAt: iso(row.created_at),
  updatedAt: iso(row.updated_at),
});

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

const cursorOf = (value: string | undefined) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
};

/** How many unopened feedbacks the overview counts before showing "20+". */
const UNOPENED_CAP = 20;

export const feedbackRoutes = new Hono()
  /**
   * `GET /site-api/feedback/unopened`: the member's completed reviews they have
   * not opened yet, for the overview's card. Bounded (no count over the table):
   * at most UNOPENED_CAP + 1 ids, shown as "20+" beyond the cap. These queries
   * never touch `host_profile_ids`, so plain Prisma is fine here.
   */
  .get('/unopened', withViewer, requireMember, withDb, async c => {
    const rows = await c.var.db.feedbackSubmission.findMany({
      select: {id: true},
      where: {profileId: c.var.viewer.profileId ?? -1, reviewStatus: 'completed', openedAt: null},
      orderBy: {id: 'desc'},
      take: UNOPENED_CAP + 1,
    });
    return c.json({count: Math.min(rows.length, UNOPENED_CAP), more: rows.length > UNOPENED_CAP});
  })
  /** `POST /site-api/feedback/opened`: the member opened their feedback; mark every completed one as opened. */
  .post('/opened', withViewer, requireMember, withDb, async c => {
    const {count} = await c.var.db.feedbackSubmission.updateMany({
      where: {profileId: c.var.viewer.profileId ?? -1, reviewStatus: 'completed', openedAt: null},
      data: {openedAt: new Date()},
    });
    return c.json({opened: count});
  })
  .get('/', pageQuery, withViewer, requireMember, withDb, async c => {
    const cursor = cursorOf(c.req.valid('query').before);
    const rows = await c.var.db.$queryRaw<FeedbackRow[]>`
      SELECT ${COLUMNS} FROM feedback_submissions
      WHERE profile_id = ${c.var.viewer.profileId!}
        ${cursor ? Prisma.sql`AND id < ${cursor}` : Prisma.empty}
      ORDER BY id DESC
      LIMIT ${PAGE_SIZE + 1}`;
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
    const [row] = await c.var.db.$queryRaw<FeedbackRow[]>`
      INSERT INTO feedback_submissions (profile_id, host_profile_ids, title, work_url, brief, package_key, updated_at)
      VALUES (${c.var.viewer.profileId!}, ${`{${input.hostProfileIds.join(',')}}`}::int4[], ${input.title},
        ${input.workUrl}, ${input.brief}, ${input.packageKey}, CURRENT_TIMESTAMP)
      RETURNING ${COLUMNS}`;
    return c.json({submission: toSubmission(row)}, 201);
  });
