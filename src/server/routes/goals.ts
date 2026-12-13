import {Hono} from 'hono';
import {validator} from 'hono/validator';

import type {GoalMilestone, GoalPace, Member, MemberGoal, MilestoneStatus} from '../../lib/types';
import {communityGet} from '../../platform/api';
import {platformProblem, problem, requireMember, requirePermission, withDb, withViewer} from '../../platform/guards';
import {CODENAMES} from '../../platform/permissions';
import type {PrismaClient} from '../../generated/prisma/client';

/**
 * Member goals, AGREED WITH A HOST: up to 3 goals per member, each broken into
 * up to 3 small milestones and an agreed deadline. Hosts (the same permission
 * as host notes) write the goals, milestones and deadlines. The member marks a milestone done (`claimed`); it only
 * counts once a host confirms it (`done`). A goal's progress is the share of
 * its milestones that are `done`. The member is always named by their profile
 * slug and resolved through the platform, never by an id the browser sends.
 *
 *   GET    /site-api/goals                                         own goals          (member)
 *   POST   /site-api/goals/milestones/:id/claim                    "I've done this"   (member)
 *   DELETE /site-api/goals/milestones/:id/claim                    take that back     (member)
 *   GET    /site-api/goals/members/:slug                           a member + goals   (host)
 *   PUT    /site-api/goals/members/:slug                           set goals + steps  (host)
 *   POST   /site-api/goals/members/:slug/milestones/:id/confirm    count it as done   (host)
 *   POST   /site-api/goals/members/:slug/milestones/:id/reopen     back to to-do      (host)
 */
export const MANAGE_GOALS = CODENAMES.SITE_UPDATE;
export const GOAL_TITLE_MAX = 80;
export const GOAL_COUNT_MAX = 3;
export const MILESTONE_TITLE_MAX = 120;
/** Enforced here; the database's CHECK still allows 5 (looser, so no migration was needed). */
export const MILESTONE_COUNT_MAX = 3;

const milestoneSelect = {id: true, position: true, title: true, status: true, confirmedByName: true} as const;
const goalSelect = {
  id: true, position: true, title: true, agreedByName: true, dueDate: true, agreedAt: true, updatedAt: true,
  milestones: {select: milestoneSelect, orderBy: [{position: 'asc' as const}, {id: 'asc' as const}]},
};
type MilestoneRow = {id: number; position: number; title: string; status: string; confirmedByName: string | null};
type GoalRow = {id: number; position: number; title: string; agreedByName: string | null; dueDate: Date | null; agreedAt: Date; updatedAt: Date; milestones: MilestoneRow[]};

const DAY = 86_400_000;
/** Today's date at 00:00 UTC (deadlines are calendar dates, kept in UTC). */
const todayUtc = () => { const now = new Date(); return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()); };
const isoDate = (date: Date) => date.toISOString().slice(0, 10);
/** How far behind the time used a goal may be and still count as on track (percentage points). */
const PACE_SLACK = 15;

function paceOf(progress: number, agreedAt: Date, dueDate: Date | null): {pace: GoalPace; daysLeft: number | null} {
  if (!dueDate) return {pace: progress >= 100 ? 'done' : 'no_date', daysLeft: null};
  const daysLeft = Math.round((dueDate.getTime() - todayUtc()) / DAY);
  if (progress >= 100) return {pace: 'done', daysLeft};
  // Past the date and not finished: behind (there is no separate "overdue").
  if (daysLeft < 0) return {pace: 'behind', daysLeft};
  // The deadline day counts in full: the window ends at the end of it.
  const end = dueDate.getTime() + DAY;
  const used = (Date.now() - agreedAt.getTime()) / Math.max(DAY, end - agreedAt.getTime());
  const expected = Math.min(100, Math.max(0, used * 100));
  return {pace: progress + PACE_SLACK < expected ? 'behind' : 'on_track', daysLeft};
}

const toMilestone = (row: MilestoneRow): GoalMilestone => ({...row, status: (['todo', 'claimed', 'done'].includes(row.status) ? row.status : 'todo') as MilestoneStatus});
const toGoal = (row: GoalRow): MemberGoal => {
  const milestones = row.milestones.map(toMilestone);
  const done = milestones.filter(m => m.status === 'done').length;
  const progress = milestones.length ? Math.round((done / milestones.length) * 100) : 0;
  return {
    position: row.position,
    title: row.title,
    dueDate: row.dueDate ? isoDate(row.dueDate) : null,
    ...paceOf(progress, row.agreedAt, row.dueDate),
    agreedAt: row.agreedAt.toISOString(),
    progress,
    agreedByName: row.agreedByName,
    milestones,
    updatedAt: row.updatedAt.toISOString(),
  };
};

/** Every goal of one member, with its milestones (at most 3 × 3 rows). */
const goalsOf = async (db: PrismaClient, profileId: number): Promise<MemberGoal[]> =>
  (await db.memberGoal.findMany({select: goalSelect, where: {profileId}, orderBy: {position: 'asc'}, take: GOAL_COUNT_MAX})).map(toGoal);

const goalsBody = validator('json', (value, c) => {
  const raw = (value ?? {}) as {goals?: unknown};
  const list = Array.isArray(raw.goals) ? raw.goals : [];
  if (list.length > GOAL_COUNT_MAX) return c.json(problem('invalid_goals', `Set up to ${GOAL_COUNT_MAX} goals.`), 422);
  const goals: {title: string; milestones: string[]; dueDate: string}[] = [];
  const latest = todayUtc() + 5 * 366 * DAY;
  for (const [index, item] of list.entries()) {
    const v = (item ?? {}) as {title?: unknown; milestones?: unknown; dueDate?: unknown};
    const title = typeof v.title === 'string' ? v.title.trim() : '';
    const dueDate = typeof v.dueDate === 'string' ? v.dueDate.trim() : '';
    const steps = Array.isArray(v.milestones) ? v.milestones : [];
    if (steps.some(step => typeof step !== 'string')) return c.json(problem('invalid_goals', 'Milestones must be text.'), 422);
    const milestones = (steps as string[]).map(step => step.trim()).filter(Boolean);
    if (!title) {
      // An empty slot is dropped, unless it has milestones without a goal.
      if (milestones.length) return c.json({...problem('invalid_goals', 'Give this goal a title, or clear its milestones.'), field: `goal${index + 1}`}, 422);
      continue;
    }
    if (title.length > GOAL_TITLE_MAX) return c.json({...problem('invalid_goals', `Keep each goal to ${GOAL_TITLE_MAX} characters or fewer.`), field: `goal${index + 1}`}, 422);
    if (milestones.length > MILESTONE_COUNT_MAX) return c.json({...problem('invalid_goals', `Use at most ${MILESTONE_COUNT_MAX} milestones per goal.`), field: `milestones${index + 1}`}, 422);
    if (milestones.some(step => step.length > MILESTONE_TITLE_MAX)) return c.json({...problem('invalid_goals', `Keep each milestone to ${MILESTONE_TITLE_MAX} characters or fewer.`), field: `milestones${index + 1}`}, 422);
    if (!dueDate) return c.json({...problem('invalid_goals', 'Set the date you agreed for this goal.'), field: `due${index + 1}`}, 422);
    const due = /^\d{4}-\d{2}-\d{2}$/.test(dueDate) ? Date.parse(`${dueDate}T00:00:00Z`) : NaN;
    if (!Number.isFinite(due) || isoDate(new Date(due)) !== dueDate) return c.json({...problem('invalid_goals', 'Use a real date, like 2027-03-31.'), field: `due${index + 1}`}, 422);
    if (due > latest) return c.json({...problem('invalid_goals', 'Pick a date within the next 5 years.'), field: `due${index + 1}`}, 422);
    goals.push({title, milestones, dueDate});
  }
  if (!goals.length) return c.json({...problem('invalid_goals', 'Write at least one goal.'), field: 'goal1'}, 422);
  return {goals};
});

const SLUG = /^[a-z0-9-]{1,100}$/;
const idOf = (value: unknown) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
const milestoneParam = validator('param', (value, c) => {
  if (!idOf(value.id)) return c.json(problem('not_found', 'That milestone does not exist.'), 404);
  return {id: String(value.id)};
});
const memberParam = validator('param', (value, c) => {
  const slug = String(value.slug ?? '');
  if (!SLUG.test(slug)) return c.json(problem('not_found', 'That member could not be found.'), 404);
  return {slug};
});
const memberMilestoneParam = validator('param', (value, c) => {
  const slug = String(value.slug ?? '');
  if (!SLUG.test(slug)) return c.json(problem('not_found', 'That member could not be found.'), 404);
  if (!idOf(value.id)) return c.json(problem('not_found', 'That milestone does not exist.'), 404);
  return {slug, id: String(value.id)};
});

/** The member behind a slug, from the platform (Community Key), or null. */
async function memberBySlug(url: string, slug: string): Promise<Member | null> {
  const profile = await communityGet<Record<string, unknown>>(url, `/profile/${encodeURIComponent(slug)}`);
  const id = Number(profile?.id);
  if (!profile || !Number.isSafeInteger(id) || id < 1) return null;
  const name = String(profile.displayName ?? '').trim() || [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || 'Member';
  const avatar = typeof profile.avatar === 'string' && profile.avatar ? profile.avatar : null;
  return {id, slug, name: name.slice(0, 120), avatar, role: null};
}

/** Resolves the member, or the 404 / platform error to answer with. */
async function resolveMember(url: string, slug: string) {
  try {
    const member = await memberBySlug(url, slug);
    if (member) return {ok: true as const, member};
    return {ok: false as const, status: 404 as const, body: problem('not_found', 'That member could not be found.')};
  } catch (err) {
    return {ok: false as const, ...platformProblem(err)};
  }
}

export const goalRoutes = new Hono()
  // ---- the member: read own goals, mark a milestone done (or take it back)
  .get('/', withViewer, requireMember, withDb, async c => {
    return c.json({goals: await goalsOf(c.var.db, c.var.viewer.profileId ?? -1)});
  })
  .post('/milestones/:id/claim', milestoneParam, withViewer, requireMember, withDb, async c => {
    const id = Number(c.req.valid('param').id);
    const profileId = c.var.viewer.profileId ?? -1;
    const {count} = await c.var.db.goalMilestone.updateMany({
      where: {id, status: 'todo', goal: {profileId}},
      data: {status: 'claimed', claimedAt: new Date()},
    });
    if (!count) return c.json(problem('conflict', 'That milestone is not open any more. Refresh to see the latest.'), 409);
    return c.json({goals: await goalsOf(c.var.db, profileId)});
  })
  .delete('/milestones/:id/claim', milestoneParam, withViewer, requireMember, withDb, async c => {
    const id = Number(c.req.valid('param').id);
    const profileId = c.var.viewer.profileId ?? -1;
    const {count} = await c.var.db.goalMilestone.updateMany({
      where: {id, status: 'claimed', goal: {profileId}},
      data: {status: 'todo', claimedAt: null},
    });
    if (!count) return c.json(problem('conflict', 'That milestone is no longer awaiting your host. Refresh to see the latest.'), 409);
    return c.json({goals: await goalsOf(c.var.db, profileId)});
  })

  // ---- hosts: a member's goals and milestones
  .get('/members/:slug', memberParam, withViewer, requireMember, requirePermission(MANAGE_GOALS), withDb, async c => {
    const found = await resolveMember(c.req.url, c.req.valid('param').slug);
    if (!found.ok) return c.json(found.body, found.status);
    return c.json({member: found.member, goals: await goalsOf(c.var.db, found.member.id)});
  })
  .put('/members/:slug', memberParam, goalsBody, withViewer, requireMember, requirePermission(MANAGE_GOALS), withDb, async c => {
    const found = await resolveMember(c.req.url, c.req.valid('param').slug);
    if (!found.ok) return c.json(found.body, found.status);
    const {goals} = c.req.valid('json');
    const db = c.var.db;
    const profileId = found.member.id;
    const agreedByName = (c.var.viewer.name ?? 'Host').slice(0, 120);
    const existing = await db.memberGoal.findMany({
      select: {id: true, position: true, title: true, dueDate: true, milestones: {select: {title: true, status: true, claimedAt: true, confirmedAt: true, confirmedByName: true}}},
      where: {profileId},
      take: GOAL_COUNT_MAX,
    });
    // A new or changed deadline must not be in the past; an unchanged one may be
    // (so a host can still edit an overdue goal's milestones).
    const savedDue = new Map(existing.map(goal => [goal.title, goal.dueDate ? isoDate(goal.dueDate) : null]));
    const past = goals.findIndex(goal => goal.dueDate < isoDate(new Date(todayUtc())) && savedDue.get(goal.title) !== goal.dueDate);
    if (past >= 0) return c.json({...problem('invalid_goals', 'Pick today or a later date.'), field: `due${past + 1}`}, 422);
    const titleAt = new Map(existing.map(goal => [goal.position, goal.title]));
    // A milestone keeps its state (claimed / confirmed) when the same goal still
    // has a milestone with the same wording, even if goals or steps were reordered.
    const kept = new Map(existing.map(goal => [goal.title, new Map(goal.milestones.map(m => [m.title, m]))]));
    await db.memberGoal.deleteMany({where: {profileId, position: {gt: goals.length}}});
    for (const [index, goal] of goals.entries()) {
      const position = index + 1;
      const dueDate = new Date(`${goal.dueDate}T00:00:00Z`);
      // Rewording a goal (a new goal in this slot) starts its time window again.
      const reworded = titleAt.get(position) !== goal.title;
      const row = await db.memberGoal.upsert({
        where: {profileId_position: {profileId, position}},
        create: {profileId, position, title: goal.title, agreedByName, dueDate},
        update: {title: goal.title, agreedByName, dueDate, ...(reworded ? {agreedAt: new Date()} : {})},
        select: {id: true},
      });
      const previous = kept.get(goal.title);
      await db.goalMilestone.deleteMany({where: {goalId: row.id}});
      if (goal.milestones.length) {
        await db.goalMilestone.createMany({
          data: goal.milestones.map((title, step) => {
            const old = previous?.get(title);
            return {
              goalId: row.id, position: step + 1, title,
              status: old?.status ?? 'todo',
              claimedAt: old?.claimedAt ?? null,
              confirmedAt: old?.confirmedAt ?? null,
              confirmedByName: old?.confirmedByName ?? null,
            };
          }),
        });
      }
    }
    return c.json({member: found.member, goals: await goalsOf(db, profileId)});
  })
  .post('/members/:slug/milestones/:id/confirm', memberMilestoneParam, withViewer, requireMember, requirePermission(MANAGE_GOALS), withDb, async c => {
    const param = c.req.valid('param');
    const found = await resolveMember(c.req.url, param.slug);
    if (!found.ok) return c.json(found.body, found.status);
    const {count} = await c.var.db.goalMilestone.updateMany({
      where: {id: Number(param.id), status: {in: ['todo', 'claimed']}, goal: {profileId: found.member.id}},
      data: {status: 'done', confirmedAt: new Date(), confirmedByName: (c.var.viewer.name ?? 'Host').slice(0, 120)},
    });
    if (!count) return c.json(problem('conflict', 'That milestone is already confirmed or no longer exists. Refresh to see the latest.'), 409);
    return c.json({member: found.member, goals: await goalsOf(c.var.db, found.member.id)});
  })
  .post('/members/:slug/milestones/:id/reopen', memberMilestoneParam, withViewer, requireMember, requirePermission(MANAGE_GOALS), withDb, async c => {
    const param = c.req.valid('param');
    const found = await resolveMember(c.req.url, param.slug);
    if (!found.ok) return c.json(found.body, found.status);
    const {count} = await c.var.db.goalMilestone.updateMany({
      where: {id: Number(param.id), status: {in: ['claimed', 'done']}, goal: {profileId: found.member.id}},
      data: {status: 'todo', claimedAt: null, confirmedAt: null, confirmedByName: null},
    });
    if (!count) return c.json(problem('conflict', 'That milestone is already open or no longer exists. Refresh to see the latest.'), 409);
    return c.json({member: found.member, goals: await goalsOf(c.var.db, found.member.id)});
  });
