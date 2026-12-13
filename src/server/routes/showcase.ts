import {Hono} from 'hono';

import type {ShowcaseItem} from '../../lib/types';
import {communityGet} from '../../platform/api';
import {config} from '../../platform/config';
import {requireMember, withViewer} from '../../platform/guards';

/**
 * `GET /site-api/showcase` — the dashboard's spotlight slider: the next few
 * upcoming events and the newest courses, read SERVER TO SERVER with the
 * Community Key (`/event/agenda`, `/course`). Members only. Each source fails
 * on its own: a slow or switched-off module leaves its slides out, never a 500.
 */
const LIMIT = 4;

const text = (value: unknown, max = 160) => {
  if (typeof value !== 'string') return null;
  const plain = value.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) return null;
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
};
const str = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null);
const slugPath = (prefix: string, slug: unknown) => (typeof slug === 'string' && slug ? `${prefix}/${encodeURIComponent(slug)}` : prefix);

async function upcomingEvents(url: string): Promise<ShowcaseItem[]> {
  const raw = await communityGet<{data?: Record<string, unknown>[]}>(url, `/event/agenda?filter=upcoming&limit=${LIMIT}`);
  return (raw?.data ?? []).slice(0, LIMIT).map(row => ({
    kind: 'event' as const,
    id: `event-${Number(row.id)}`,
    title: String(row.name ?? 'Event'),
    description: text(row.description),
    image: str(row.coverImage),
    href: slugPath('/events', row.slug),
    startsAt: str(row.startDatetime),
    detail: row.locationType === 'in_person' ? 'In person' : row.locationType === 'tbd' ? 'Location to be announced' : 'Online',
  }));
}

async function newCourses(url: string): Promise<ShowcaseItem[]> {
  const raw = await communityGet<{data?: Record<string, unknown>[]}>(url, `/course?limit=${LIMIT}`);
  return (raw?.data ?? []).slice(0, LIMIT).map(row => {
    const lessons = Number(row.totalPublishedLessons ?? 0);
    return {
      kind: 'course' as const,
      id: `course-${Number(row.id)}`,
      title: String(row.name ?? 'Course'),
      description: text(row.shortDescription),
      image: str(row.coverImage),
      href: slugPath('/courses', row.slug),
      startsAt: null,
      detail: lessons > 0 ? `${lessons} lesson${lessons === 1 ? '' : 's'}` : null,
      };
  });
}

/**
 * DESIGN SAMPLES, editor Preview only (`config.preview`), and only while the
 * community has no real events or courses: they let the slider be designed
 * before there is content. A live site never sends them.
 */
const inDays = (days: number, hour: number) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(hour, 0, 0, 0);
  return date.toISOString();
};
const unsplash = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1400&h=700&q=80`;
const sampleItems = (): ShowcaseItem[] => [
  {kind: 'event', id: 'sample-event-1', title: 'Friday Night Hangout: Show & Tell', description: 'Bring something you’re working on, grab a drink and share it with the room. Five-minute slots, warm crowd, zero pressure.', image: unsplash('photo-1529156069898-49953e39b3ac'), href: '/events', startsAt: inDays(3, 18), detail: 'Online'},
  {kind: 'course', id: 'sample-course-1', title: 'Finding Your Creative Rhythm', description: 'A gentle six-part course on building a practice that sticks: small habits, honest feedback and room to experiment.', image: unsplash('photo-1455390582262-044cdead277a'), href: '/courses', startsAt: null, detail: '12 lessons'},
  {kind: 'event', id: 'sample-event-2', title: 'Portfolio Review Circle', description: 'Our hosts look at your work live and share one clear next step. Limited seats, so book early.', image: unsplash('photo-1522202176988-66273c2fd55f'), href: '/events', startsAt: inDays(8, 16), detail: 'In person'},
  {kind: 'course', id: 'sample-course-2', title: 'Pitching Your Work With Confidence', description: 'Short lessons on telling the story behind what you make, from a two-line intro to a full pitch.', image: unsplash('photo-1475721027785-f74eccf877e2'), href: '/courses', startsAt: null, detail: '8 lessons'},
];

export const showcaseRoutes = new Hono().get('/', withViewer, requireMember, async c => {
  const [events, courses] = await Promise.allSettled([upcomingEvents(c.req.url), newCourses(c.req.url)]);
  const e = events.status === 'fulfilled' ? events.value : [];
  const k = courses.status === 'fulfilled' ? courses.value : [];
  // Alternate event, course, event… so both kinds get the spotlight.
  const items: ShowcaseItem[] = [];
  for (let i = 0; i < Math.max(e.length, k.length); i++) {
    if (e[i]) items.push(e[i]);
    if (k[i]) items.push(k[i]);
  }
  if (!items.length && config.preview) return c.json({items: sampleItems()});
  return c.json({items});
});
