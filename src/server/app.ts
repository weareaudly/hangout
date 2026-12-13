import {Hono} from 'hono';

import type {Abilities} from '../lib/types';
import {config} from '../platform/config';
import {problem, sameOrigin} from '../platform/guards';
import {isPreview} from '../platform/api';
import {jobRoutes, MANAGE_JOBS} from './routes/jobs';
import {channelRoutes} from './routes/channels';
import {feedbackRoutes} from './routes/feedback';
import {goalRoutes, MANAGE_GOALS} from './routes/goals';
import {showcaseRoutes} from './routes/showcase';
import {hostNoteRoutes, MANAGE_HOST_NOTES} from './routes/host-notes';
import {memberRoutes} from './routes/members';
import {postRoutes} from './routes/posts';
import {siteRoutes} from './routes/site';
import {uploadRoutes} from './routes/uploads';
import {getViewer, getViewerPermissions, grants} from '../platform/viewer';

/**
 * The Site API: this site's ONLY backend, one Hono app at `/site-api/*`.
 *
 * Everything reads and writes through it: the Astro pages call it IN-PROCESS
 * (`src/server/backend.ts`), the portal calls it from the browser (typed `hc`,
 * `src/portal/api.ts`). Mounted by ONE catch-all page,
 * `src/pages/site-api/[...path].ts`. One Worker serves the pages, this API and
 * the portal: one build, one deploy.
 *
 *   GET  /health        what this site has been given (booleans only)
 *   GET  /me            the visitor + what they may do here
 *   GET  /site          the community's brand                 routes/site.ts
 *   *    /posts/...     the community's blog (public API)      routes/posts.ts
 *   *    /jobs/...      the job board (Site Database)          routes/jobs.ts
 *   GET  /members      members directory (Community Key)      routes/members.ts
 *   *    /host-notes   hosts' notes to members (Site Database) routes/host-notes.ts
 *   *    /goals        members' goals, set by hosts (Site DB)  routes/goals.ts
 *   *    /uploads       a member's files (Site Database)       routes/uploads.ts
 *
 * Add a feature as a new `routes/<name>.ts` and one `.route()` line below,
 * CHAINED so `AppType` carries every route to the typed client. Errors are
 * JSON `{error, message}`. `sameOrigin` refuses every cross-site write; keep
 * it (a webhook that must accept one gets its own app, mounted before it).
 */
export const app = new Hono()
  .basePath('/site-api')
  .use(sameOrigin)

  .get('/health', c =>
    c.json({
      ok: true,
      preview: isPreview(),
      database: Boolean(config.databaseUrl),
      communityKey: Boolean(config.communityKey),
    })
  )

  // `abilities` only decides what the UI SHOWS; every guarded route checks again.
  // The two lookups run in PARALLEL (and once per request): one round trip.
  .get('/me', async c => {
    const [viewer, perms] = await Promise.all([
      getViewer(c.req.raw),
      getViewerPermissions(c.req.raw),
    ]);
    c.header('Cache-Control', 'private, no-store');
    const permissions = viewer.state === 'member' ? perms : new Set<string>();
    const abilities: Abilities = {
      manageJobs: grants(permissions, MANAGE_JOBS),
      manageHostNotes: grants(permissions, MANAGE_HOST_NOTES),
      manageGoals: grants(permissions, MANAGE_GOALS),
    };
    return c.json({viewer, abilities});
  })

  .route('/site', siteRoutes)
  .route('/posts', postRoutes)
  .route('/jobs', jobRoutes)
  .route('/channels', channelRoutes)
  .route('/feedback', feedbackRoutes)
  .route('/goals', goalRoutes)
  .route('/members', memberRoutes)
  .route('/showcase', showcaseRoutes)
  .route('/host-notes', hostNoteRoutes)
  .route('/uploads', uploadRoutes)

  .notFound(c => c.json(problem('not_found', 'No such Site API route.'), 404))
  .onError((err, c) => {
    // The message only: an error object can carry request details.
    console.error(`site-api ${c.req.method} ${c.req.path}: ${err.message}`);
    return c.json(problem('internal_error', 'Something went wrong.'), 500);
  });

export type AppType = typeof app;
