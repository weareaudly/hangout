import {Hono} from 'hono';
import {validator} from 'hono/validator';

import type {HostNote} from '../../lib/types';
import {communityGet} from '../../platform/api';
import {platformProblem, problem, requireMember, requirePermission, withDb, withViewer} from '../../platform/guards';
import {CODENAMES} from '../../platform/permissions';

/**
 * Host notes: a short personal message from a host (an admin) to one member,
 * or to everyone. The member's portal overview shows the newest one meant for
 * them. Stored in the Site Database; community chat is not readable by a Site.
 *
 *   GET    /site-api/host-notes/latest   the newest note for the visitor   (member)
 *   GET    /site-api/host-notes?before=  every note, newest first          (admin)
 *   POST   /site-api/host-notes          write one                         (admin)
 *   DELETE /site-api/host-notes/:id      remove one                        (admin)
 */
export const MANAGE_HOST_NOTES = CODENAMES.SITE_UPDATE;
export const HOST_NOTE_MAX = 500;
const PAGE_SIZE = 20;

const select = {
  id: true,
  authorName: true,
  authorAvatar: true,
  authorSlug: true,
  recipientProfileId: true,
  recipientName: true,
  message: true,
  createdAt: true,
} as const;

type Row = {
  id: number; authorName: string; authorAvatar: string | null; authorSlug: string | null;
  recipientProfileId: number | null; recipientName: string | null; message: string; createdAt: Date;
};
const toNote = (row: Row): HostNote => ({...row, createdAt: row.createdAt.toISOString()});

const pageQuery = validator('query', value => {
  const n = Number(value.before);
  return {before: Number.isSafeInteger(n) && n > 0 ? n : undefined};
});

const noteBody = validator('json', (value, c) => {
  const v = (value ?? {}) as Record<string, unknown>;
  const message = typeof v.message === 'string' ? v.message.trim() : '';
  const recipientSlug = typeof v.recipientSlug === 'string' && v.recipientSlug.trim() ? v.recipientSlug.trim() : null;
  if (message.length < 1 || message.length > HOST_NOTE_MAX) {
    return c.json(problem('invalid_host_note', `Write a message of 1 to ${HOST_NOTE_MAX} characters.`), 422);
  }
  if (recipientSlug !== null && !/^[a-z0-9-]{1,100}$/.test(recipientSlug)) {
    return c.json(problem('invalid_recipient', 'Choose a member from the list, or send it to everyone.'), 422);
  }
  return {message, recipientSlug};
});

const idParam = validator('param', (value, c) => {
  const id = Number(value.id);
  if (!Number.isSafeInteger(id) || id < 1) return c.json(problem('not_found', 'That note does not exist.'), 404);
  return {id};
});

export const hostNoteRoutes = new Hono()
  .get('/latest', withViewer, requireMember, withDb, async c => {
    const me = c.var.viewer.profileId;
    const row = await c.var.db.hostNote.findFirst({
      select,
      where: me ? {OR: [{recipientProfileId: me}, {recipientProfileId: null}]} : {recipientProfileId: null},
      orderBy: {id: 'desc'},
    });
    return c.json({note: row ? toNote(row) : null});
  })
  .get('/', pageQuery, withViewer, requireMember, requirePermission(MANAGE_HOST_NOTES), withDb, async c => {
    const {before} = c.req.valid('query');
    const rows = await c.var.db.hostNote.findMany({
      select,
      where: before ? {id: {lt: before}} : {},
      orderBy: {id: 'desc'},
      take: PAGE_SIZE + 1,
    });
    const notes = rows.slice(0, PAGE_SIZE).map(toNote);
    return c.json({notes, nextBefore: rows.length > PAGE_SIZE ? notes.at(-1)!.id : null});
  })
  .post('/', noteBody, withViewer, requireMember, requirePermission(MANAGE_HOST_NOTES), withDb, async c => {
    const {message, recipientSlug} = c.req.valid('json');
    const viewer = c.var.viewer;
    // The recipient comes from the platform, never from what the browser says about them.
    let recipient: {id: number; name: string} | null = null;
    if (recipientSlug) {
      try {
        const profile = await communityGet<Record<string, unknown>>(c.req.url, `/profile/${encodeURIComponent(recipientSlug)}`);
        const id = Number(profile?.id);
        if (!profile || !Number.isSafeInteger(id) || id < 1) {
          return c.json(problem('invalid_recipient', 'That member could not be found. Choose another one.'), 422);
        }
        const name = String(profile.displayName ?? '').trim() || [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || 'Member';
        recipient = {id, name: name.slice(0, 120)};
      } catch (err) {
        const {status, body} = platformProblem(err);
        return c.json(body, status);
      }
    }
    const row = await c.var.db.hostNote.create({
      data: {
        authorProfileId: viewer.profileId ?? 0,
        authorName: (viewer.name ?? 'Host').slice(0, 120),
        authorAvatar: viewer.avatar?.slice(0, 1000) ?? null,
        authorSlug: viewer.profileSlug?.slice(0, 200) ?? null,
        recipientProfileId: recipient?.id ?? null,
        recipientName: recipient?.name ?? null,
        message,
      },
      select,
    });
    return c.json({note: toNote(row)}, 201);
  })
  .delete('/:id', idParam, withViewer, requireMember, requirePermission(MANAGE_HOST_NOTES), withDb, async c => {
    const {id} = c.req.valid('param');
    const {count} = await c.var.db.hostNote.deleteMany({where: {id}});
    if (!count) return c.json(problem('not_found', 'That note was already removed.'), 404);
    return c.json({ok: true});
  });
