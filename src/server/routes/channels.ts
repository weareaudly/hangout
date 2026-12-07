import {Hono} from 'hono';

import type {Channel} from '../../lib/types';
import {communityGet} from '../../platform/api';
import {requireMember, withViewer} from '../../platform/guards';

/** `GET /site-api/channels` — the community's available channels. */
export const channelRoutes = new Hono().get('/', withViewer, requireMember, async c => {
  const raw = await communityGet<Record<string, unknown>[]>(c.req.url, '/channel').catch(() => null);
  const channels: Channel[] = (Array.isArray(raw) ? raw : []).map(row => ({
    id: Number(row.id),
    name: String(row.name ?? 'Channel'),
    slug: String(row.slug ?? ''),
    type: String(row.type ?? 'feed'),
    emoji: typeof row.emoji === 'string' ? row.emoji : null,
    icon: typeof row.icon === 'string' ? row.icon : null,
  }));
  return c.json({channels});
});
