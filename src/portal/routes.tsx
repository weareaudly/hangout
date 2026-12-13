import {useInfiniteQuery, useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {createRootRoute, createRoute, Link, Outlet, useNavigate, useRouterState} from '@tanstack/react-router';
import {type CSSProperties, useEffect, useRef, useState} from 'react';

import {logout} from '../platform/browser';
import {JOB_TYPES, type Abilities, type FeedbackSubmission, type GoalMilestone, type HostNote, type Job, type JobsPage, type Member, type MemberGoal, type ShowcaseItem, type Viewer} from '../lib/types';
import {api, errorMessage, read} from './api';
import {Button, Field, type Rule, rules, useForm} from './ui';

/** Mirrors `HOST_NOTE_MAX` in `src/server/routes/host-notes.ts`. */
const HOST_NOTE_MAX = 500;

const NAV = [
  {to: '/', label: 'Overview', icon: '◌', exact: true},
  {to: '/feedback', label: 'Feedback Machine', icon: '✦'},
  {to: '/jobs', label: 'Jobs', icon: '▤'},
] as const;
/** Admin-only (`abilities.manageHostNotes`); the routes enforce it again. */
const HOST_NOTES_NAV = {to: '/host-notes', label: 'Host notes', icon: '✉'} as const;
/** Admin-only (`abilities.manageGoals`); the routes enforce it again. */
const MEMBER_GOALS_NAV = {to: '/member-goals', label: 'Member goals', icon: '◎'} as const;
const FEEDBACK_NAV_ITEMS = [
  {to: '/feedback', label: 'Request Feedback', icon: '◌'},
  {to: '/feedback/history', label: 'History', icon: '◷'},
] as const;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]?.toUpperCase() ?? '').join('');

function ErrorNote({error}: {error: unknown}) {
  return <p className="portal-notice portal-notice-error">{errorMessage(error)}</p>;
}

function useMe() {
  return useQuery({queryKey: ['me'], queryFn: () => read<{viewer: Viewer; abilities: Abilities}>(api.me.$get()), staleTime: 60_000});
}

function Avatar({viewer}: {viewer: Viewer}) {
  return viewer.avatar ? <img className="portal-avatar" src={viewer.avatar} alt="" width={38} height={38} /> : <span className="portal-avatar portal-avatar-fallback" aria-hidden="true">{initials(viewer.name ?? 'Member')}</span>;
}

const ICONS = {
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  card: 'M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 10h20',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  spark: 'M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2z',
  chat: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  calendar: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM16 2v4M8 2v4M3 10h18',
} as const;

function Icon({name}: {name: keyof typeof ICONS}) {
  return <svg className="portal-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]}/></svg>;
}

/** Jump to a dashboard screen or a community page. Portal screens are client routes; community pages are plain links (the App owns them). */
const SEARCH_TARGETS = [
  {label: 'Overview', to: '/', internal: true},
  {label: 'Feedback Machine', to: '/feedback', internal: true},
  {label: 'Request feedback', to: '/feedback/request', internal: true},
  {label: 'Feedback history', to: '/feedback/history', internal: true},
  {label: 'Jobs', to: '/jobs', internal: true},
  {label: 'Community feed', to: '/feeds', internal: false},
  {label: 'Events', to: '/events', internal: false},
  {label: 'Members', to: '/members', internal: false},
  {label: 'Notifications', to: '/notifications', internal: false},
] as const;

function QuickSearch({id, className}: {id: string; className: string}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const q = query.trim().toLowerCase();
  const matches = q ? SEARCH_TARGETS.filter(target => target.label.toLowerCase().includes(q)) : [];
  const go = (target: (typeof SEARCH_TARGETS)[number]) => {
    setQuery('');
    setOpen(false);
    if (target.internal) void navigate({to: target.to});
    else window.location.assign(target.to);
  };
  return (
    <form className={`portal-search ${className}`} role="search" noValidate onSubmit={event => { event.preventDefault(); if (matches[0]) go(matches[0]); }}>
      <label className="sr-only" htmlFor={`${id}-input`}>Search the dashboard</label>
      <input id={`${id}-input`} type="text" placeholder="Search" autoComplete="off" value={query} aria-controls={`${id}-results`} aria-expanded={open && !!q}
        onChange={event => { setQuery(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }} />
      <Icon name="search"/>
      {open && q && <ul className="portal-search-results" id={`${id}-results`}>
        {matches.length ? matches.map(target => <li key={target.to}><button type="button" onMouseDown={event => event.preventDefault()} onClick={() => go(target)}>{target.label}{!target.internal && <span aria-hidden="true">↗</span>}</button></li>) : <li className="portal-search-none">No screen matches “{query.trim()}”.</li>}
      </ul>}
    </form>
  );
}

function useScreenTitle() {
  const path = useRouterState({select: state => state.location.pathname.replace(/^\/portal/, '') || '/'});
  if (path === HOST_NOTES_NAV.to) return HOST_NOTES_NAV.label;
  if (path === MEMBER_GOALS_NAV.to) return MEMBER_GOALS_NAV.label;
  return NAV.find(item => ('exact' in item && item.exact) ? path === item.to : path === item.to || path.startsWith(`${item.to}/`))?.label ?? 'Dashboard';
}

const rootRoute = createRootRoute({
  component: function Shell() {
    const me = useMe();
    const [menuOpen, setMenuOpen] = useState(false);
    const [feedbackNavOpen, setFeedbackNavOpen] = useState(true);
    const [signingOut, setSigningOut] = useState(false);
    const viewer = me.data?.viewer;
    const feedbackPath = useRouterState({select: state => state.location.pathname.replace(/^\/portal/, '')});
    useEffect(() => {
      if (feedbackPath !== '/feedback') setFeedbackNavOpen(true);
    }, [feedbackPath]);
    return (
      <div className="portal-shell" data-menu-open={menuOpen || undefined}>
        <aside className="portal-sidebar">
          <div className="portal-sidebar-top"><a className="portal-brand" href="/" aria-label="Hangout home"><img src="/ho-emblem-wordmark.png" alt="Hangout" /></a><button className="portal-mobile-back" type="button" aria-label="Close sidebar" onClick={() => setMenuOpen(false)}>‹</button></div>
          <nav className="portal-nav" aria-label="Dashboard navigation" onClick={() => setMenuOpen(false)}>
            <p className="portal-nav-label">Workspace</p>
            {NAV.map(item => <div key={item.to} className="portal-nav-group">{item.to === '/feedback' ? <>
              <div className="portal-nav-parent">
                <Link to={item.to} title={item.label} activeOptions={{exact: true}} className="portal-nav-link" onClick={() => setFeedbackNavOpen(open => !open)}><span className="portal-nav-icon" aria-hidden="true">{item.icon}</span><span className="portal-nav-text">{item.label}</span></Link>
              </div>
              <div className="portal-nav-subitems" id="feedback-nav-subitems" data-feedback-nav-open={feedbackNavOpen ? 'true' : 'false'} aria-hidden={!feedbackNavOpen} inert={!feedbackNavOpen}>{FEEDBACK_NAV_ITEMS.map(subitem => <Link key={subitem.to} to={subitem.to} activeOptions={{exact: true}} className={`portal-nav-sublink${feedbackPath === subitem.to ? ' is-active' : ''}`}><span aria-hidden="true">{subitem.icon}</span><span>{subitem.label}</span></Link>)}</div>
            </> : <Link to={item.to} title={item.label} activeOptions={{exact: 'exact' in item && item.exact}} className="portal-nav-link"><span className="portal-nav-icon" aria-hidden="true">{item.icon}</span><span className="portal-nav-text">{item.label}</span></Link>}</div>)}
            {(me.data?.abilities.manageHostNotes || me.data?.abilities.manageGoals) && <>
              <p className="portal-nav-label portal-nav-label-spaced">Manage</p>
              {[me.data.abilities.manageHostNotes && HOST_NOTES_NAV, me.data.abilities.manageGoals && MEMBER_GOALS_NAV].filter(item => !!item).map(item => <div key={item.to} className="portal-nav-group"><Link to={item.to} title={item.label} className="portal-nav-link"><span className="portal-nav-icon" aria-hidden="true">{item.icon}</span><span className="portal-nav-text">{item.label}</span></Link></div>)}
            </>}
          </nav>
          <div className="portal-sidebar-foot" aria-hidden="true" />
        </aside>
        {menuOpen && <button className="portal-menu-backdrop" type="button" aria-label="Close sidebar" onClick={() => setMenuOpen(false)} />}
        <div className="portal-main">
          <header className="portal-topbar">
            <button className="portal-menu-button" type="button" aria-label="Open dashboard menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>☰</button>
            <h1 className="sr-only">{useScreenTitle()}</h1>
            <QuickSearch id="portal-search" className="portal-search-desktop" />
            {viewer && <div className="portal-viewer">
              <Avatar viewer={viewer}/>
              <span className="portal-viewer-text"><span className="portal-viewer-name">{viewer.name}</span>{viewer.preview ? <span className="portal-chip">Preview</span> : <Button variant="link" size="sm" className="portal-signout" pending={signingOut} pendingLabel="Signing out…" onClick={() => { setSigningOut(true); void logout(); }}>Sign out</Button>}</span>
              <a className="portal-bell" href="/notifications" aria-label="Notifications (new)"><Icon name="bell"/><span className="portal-bell-dot" aria-hidden="true" /></a>
            </div>}
          </header>
          <main className="portal-content"><QuickSearch id="portal-search-mobile" className="portal-search-mobile" /><Outlet /></main>
        </div>
      </div>
    );
  },
  notFoundComponent: () => <div className="portal-empty"><h2>Page not found</h2><Link className="portal-link-button" to="/">Back to overview</Link></div>,
});

const overviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: function Overview() {
    const me = useMe();
    const viewer = me.data?.viewer;
    const firstName = viewer?.name?.trim().split(/\s+/)[0] ?? 'there';
    return (
      <div className="portal-page">
        {me.error && <ErrorNote error={me.error}/>}
        <section className="portal-greeting">
          <div><h2>Hey, {firstName}</h2><p>Kick off your shoes. This little corner is all yours.</p></div>
        </section>
        <div className="portal-dash">
        <div className="portal-dash-main">
          <HostNoteCard />
          <div className="portal-dash-row">
            <div className="portal-dash-stack">
              <TodayCard />
              <div className="portal-dash-minis">
                <JobsMini />
                <FeedbackMini />
              </div>
            </div>
            <GoalsCard />
          </div>
          <Showcase />
        </div>
        <aside className="portal-dash-side">
          <UpcomingHangouts />
        </aside>
        </div>
      </div>
    );
  },
});

/**
 * Job Board card: how many openings hosts have posted, and the newest one.
 * Reads the board's first page (20 a page, so "20+" beyond it; no count over
 * the table). Opens the portal's Jobs screen.
 */
function JobsMini() {
  const jobs = useQuery({queryKey: ['jobs-latest'], queryFn: () => read<JobsPage>(api.jobs.$get({query: {search: '', type: '', remote: '', before: undefined}})), staleTime: 5 * 60_000});
  const list = jobs.data?.jobs ?? [];
  const count = jobs.data ? `${list.length}${jobs.data.nextBefore ? '+' : ''}` : jobs.isPending ? '…' : '—';
  return (
    <Link className="portal-dash-card portal-dash-mini" to="/jobs" aria-busy={jobs.isPending || undefined}>
      <span className="portal-mini-label">Job Board</span>
      <strong className="portal-mini-value">{count}</strong>
      <span className="portal-mini-hint">{jobs.error ? 'Could not load jobs' : list.length ? `Newest: ${list[0].title}` : jobs.isSuccess ? 'No openings right now' : 'Open roles from hosts'}</span>
    </Link>
  );
}

/**
 * Feedback card: reviews the member has received (completed) but not opened
 * yet. Opening Feedback history marks them opened, so the number clears.
 */
function FeedbackMini() {
  const unopened = useQuery({queryKey: ['feedback-unopened'], queryFn: () => read<{count: number; more: boolean}>(api.feedback.unopened.$get())});
  const count = unopened.data ? unopened.data.count : null;
  const value = count === null ? (unopened.isPending ? '…' : '—') : `${count}${unopened.data?.more ? '+' : ''}`;
  return (
    <Link className={`portal-dash-card portal-dash-mini${count ? ' has-new' : ''}`} to="/feedback/history" aria-busy={unopened.isPending || undefined}>
      <span className="portal-mini-label">Feedback{count ? <span className="portal-mini-dot" aria-hidden="true" /> : null}</span>
      <strong className="portal-mini-value">{value}</strong>
      <span className="portal-mini-hint">{unopened.error ? 'Could not load feedback' : count ? `New review${count === 1 ? '' : 's'} to open` : 'No unopened feedback'}</span>
    </Link>
  );
}

/** Upcoming events, soonest first, from the spotlight's request (same query key: no extra call). */
function useUpcomingEvents() {
  const showcase = useQuery({queryKey: ['showcase'], queryFn: () => read<{items: ShowcaseItem[]}>(api.showcase.$get()), staleTime: 5 * 60_000});
  const events = (showcase.data?.items ?? [])
    .filter(item => item.kind === 'event')
    .sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? ''));
  return {showcase, events};
}

/**
 * The spotlight slider: upcoming events and new courses, from `/site-api/showcase`.
 * Advances on its own every 8 seconds, pauses while hovered or focused (and
 * never moves on its own for reduced motion). Hidden when there is nothing to show.
 */
function Showcase() {
  const showcase = useQuery({queryKey: ['showcase'], queryFn: () => read<{items: ShowcaseItem[]}>(api.showcase.$get()), staleTime: 5 * 60_000});
  const items = showcase.data?.items ?? [];
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reducedMotion = useRef(typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const count = items.length;
  const current = count ? index % count : 0;
  useEffect(() => {
    if (count < 2 || paused || reducedMotion.current) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % count), 8000);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (showcase.isPending) return <section className="portal-showcase portal-showcase-loading" aria-label="Spotlight" aria-busy="true"><span className="sr-only">Loading the spotlight…</span></section>;
  if (!count) return null;
  const go = (next: number) => setIndex((next + count) % count);
  return (
    <section className="portal-showcase" aria-roledescription="carousel" aria-label="Spotlight: upcoming events and new courses"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="portal-showcase-track" style={{transform: `translateX(-${current * 100}%)`}}>
        {items.map((item, i) => {
          const when = item.startsAt ? new Date(item.startsAt).toLocaleString(undefined, {weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'}) : null;
          return (
            <article key={item.id} className="portal-slide" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`} aria-hidden={i !== current} inert={i !== current}>
              {item.image && <img className="portal-slide-image" src={item.image} alt="" loading={i === 0 ? 'eager' : 'lazy'} />}
              <div className="portal-slide-body">
                <span className="portal-slide-kind">{item.kind === 'event' ? 'Upcoming event' : 'New course'}</span>
                <h3>{item.title}</h3>
                {item.description && <p>{item.description}</p>}
                <div className="portal-slide-foot">
                  <a className="portal-pill-button portal-pill-button-solid" href={item.href}><span>{item.kind === 'event' ? 'View event' : 'View course'}</span><span aria-hidden="true">↗</span></a>
                  {(when || item.detail) && <span className="portal-slide-meta">{[when, item.detail].filter(Boolean).join(' · ')}</span>}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {count > 1 && <div className="portal-showcase-controls">
        <div className="portal-showcase-dots">{items.map((item, i) => <button key={item.id} type="button" className={i === current ? 'is-active' : undefined} aria-label={`Show slide ${i + 1}: ${item.title}`} aria-current={i === current || undefined} onClick={() => go(i)} />)}</div>
        <button type="button" className="portal-showcase-arrow" aria-label="Next slide" onClick={() => go(current + 1)}>›</button>
      </div>}
    </section>
  );
}

/**
 * The live clock beside the week: the visitor's own time, updating each minute,
 * with their time zone. Screen readers get the time once (it is not announced
 * on every tick).
 */
function LiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // Tick on the minute boundary, so the minutes change in step with the real clock.
    let timer = window.setTimeout(function tick() {
      setNow(new Date());
      timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
    }, 60_000 - (Date.now() % 60_000));
    return () => window.clearTimeout(timer);
  }, []);
  const time = now.toLocaleTimeString(undefined, {hour: '2-digit', minute: '2-digit'});
  // Split "10:58 AM" so AM/PM goes under the time, with the time zone.
  const parts = new Intl.DateTimeFormat(undefined, {hour: '2-digit', minute: '2-digit', timeZoneName: 'short'}).formatToParts(now);
  const clock = parts.filter(part => ['hour', 'minute', 'literal'].includes(part.type)).map(part => part.value).join('').trim();
  const period = parts.find(part => part.type === 'dayPeriod')?.value;
  const zone = parts.find(part => part.type === 'timeZoneName')?.value;
  return (
    <div className="portal-clock" role="timer" aria-live="off" aria-label={`Local time ${time}${zone ? ` ${zone}` : ''}`}>
      <span className="portal-clock-time" aria-hidden="true">{clock}</span>
      {(period || zone) && <span className="portal-clock-zone" aria-hidden="true">{[period, zone].filter(Boolean).join(' · ')}</span>}
    </div>
  );
}

/** Two days either side of today; each day with a hangout shows its start time (and "+1" when there are more). */
function TodayCard() {
  const {events} = useUpcomingEvents();
  const today = new Date();
  const days = Array.from({length: 5}, (_, index) => {
    const day = new Date(today);
    day.setDate(today.getDate() + index - 2);
    return day;
  });
  const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  // Each day's hangouts, soonest first (events arrive sorted by start).
  const busy = new Map<string, {title: string; start: Date}[]>();
  for (const event of events) {
    if (!event.startsAt) continue;
    const start = new Date(event.startsAt);
    busy.set(dayKey(start), [...(busy.get(dayKey(start)) ?? []), {title: event.title, start}]);
  }
  /** "6pm" / "6:30pm" (or "18:00" where the locale uses 24-hour time): short enough for a day column. */
  const twelveHour = new Intl.DateTimeFormat(undefined, {hour: 'numeric'}).resolvedOptions().hour12 ?? false;
  const shortTime = (date: Date) => twelveHour
    ? date.toLocaleTimeString(undefined, {hour: 'numeric', ...(date.getMinutes() ? {minute: '2-digit'} : {})}).replace(/\s?([AP])M$/i, (_, m: string) => `${m.toLowerCase()}m`)
    : date.toLocaleTimeString(undefined, {hour: '2-digit', minute: '2-digit'});
  return (
    <section className="portal-dash-card portal-today">
      <h3>Today, {today.toLocaleDateString(undefined, {day: '2-digit', month: 'long'})}</h3>
      <div className="portal-today-body">
        <ol className="portal-week" aria-label="This week">
          {days.map((day, index) => {
            const hangouts = busy.get(dayKey(day));
            const label = hangouts?.map(h => `${h.title} at ${h.start.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'})}`).join(', ');
            return <li key={day.toISOString()} className={[index === 2 ? 'is-today' : '', hangouts ? 'has-event' : ''].filter(Boolean).join(' ') || undefined} aria-current={index === 2 ? 'date' : undefined} title={label}>
              <strong>{String(day.getDate()).padStart(2, '0')}</strong><span>{day.toLocaleDateString(undefined, {weekday: 'short'})}</span>
              {hangouts && <><span className="portal-week-time" aria-hidden="true">{shortTime(hangouts[0].start)}{hangouts.length > 1 && <sup>+{hangouts.length - 1}</sup>}</span><span className="sr-only">{`Hangout: ${label}`}</span></>}
            </li>;
          })}
        </ol>
        <LiveClock />
      </div>
    </section>
  );
}

/**
 * Upcoming Hangouts (side column): the community's next events, soonest first,
 * up to 5 (the spotlight's request returns at most 4). Event pages are the
 * community app's: plain links.
 */
function UpcomingHangouts() {
  const {showcase, events} = useUpcomingEvents();
  const list = events.slice(0, 5);
  return (
    <section className="portal-dash-card portal-hangouts" aria-labelledby="hangouts-heading">
      <div className="portal-dash-card-head"><div><h3 id="hangouts-heading">Upcoming Hangouts</h3><p>What’s on in the community</p></div><a className="portal-text-link" href="/events">See all</a></div>
      {showcase.isPending && <p className="portal-muted portal-hangouts-note" aria-busy="true">Loading hangouts…</p>}
      {showcase.error && <p className="portal-muted portal-hangouts-note">Hangouts could not be loaded right now.</p>}
      {showcase.isSuccess && list.length === 0 && <p className="portal-muted portal-hangouts-note">No hangouts scheduled yet. <a className="portal-text-link" href="/events">Browse events</a></p>}
      {list.length > 0 && <ul className="portal-shortcuts">
        {list.map(event => {
          const start = event.startsAt ? new Date(event.startsAt) : null;
          return <li key={event.id}><a className="portal-shortcut" href={event.href}>
            <span className="portal-hangout-date" aria-hidden="true">
              {start ? <><strong>{start.getDate()}</strong><small>{start.toLocaleDateString(undefined, {month: 'short'})}</small></> : <Icon name="calendar"/>}
            </span>
            <span>
              <strong>{event.title}</strong>
              <small>{[start?.toLocaleString(undefined, {weekday: 'short', hour: 'numeric', minute: '2-digit'}), event.detail].filter(Boolean).join(' · ')}</small>
            </span>
          </a></li>;
        })}
      </ul>}
    </section>
  );
}

type FeedbackValues = {
  title: string;
  workUrl: string;
  brief: string;
};
type FeedbackRequest = FeedbackValues & {hostProfileIds: number[]};

const feedbackInitial: FeedbackValues = {title: '', workUrl: '', brief: ''};
const feedbackRules = {
  title: [rules.required('Add a title for the work.'), rules.maxLength(160)],
  workUrl: [rules.required('Add a link to the work.'), rules.pattern(/^https:\/\//i, 'Use an https:// link to the work.')],
  brief: [rules.required('Tell the reviewer what you want help with.'), rules.minLength(20, 'Give the reviewer at least 20 characters of context.'), rules.maxLength(4000)],
};

function FeedbackMachine() {
    const queryClient = useQueryClient();
    const submissions = useQuery({queryKey: ['feedback'], queryFn: () => read<{submissions: FeedbackSubmission[]; nextBefore: number | null}>(api.feedback.$get({query: {before: undefined}}))});
    const hosts = useQuery({queryKey: ['feedback-hosts'], queryFn: () => read<{members: Member[]; nextCursor: string | null}>(api.members.$get({query: {cursor: undefined, search: ''}}))});
    const adminHosts = hosts.data?.members.filter(member => /admin/i.test(member.role ?? '')) ?? [];
    const [formError, setFormError] = useState<string | null>(null);
    const [selectedHosts, setSelectedHosts] = useState<number[]>([]);
    const [hostError, setHostError] = useState<string | null>(null);
    const feedbackPath = useRouterState({select: state => state.location.pathname.replace(/^\/portal/, '')});
    const feedbackTab = feedbackPath === '/feedback/request' ? 'request' : feedbackPath === '/feedback/history' ? 'history' : 'home';
    // Opening Feedback history counts as opening the member's completed feedback.
    const markOpened = useMutation({
      mutationFn: () => read<{opened: number}>(api.feedback.opened.$post()),
      onSuccess: ({opened}) => { if (opened) void queryClient.invalidateQueries({queryKey: ['feedback-unopened']}); },
    });
    const markedRef = useRef(false);
    useEffect(() => {
      if (feedbackTab !== 'history' || markedRef.current) return;
      markedRef.current = true;
      markOpened.mutate();
    }, [feedbackTab]); // eslint-disable-line react-hooks/exhaustive-deps
    const form = useForm(feedbackInitial, feedbackRules);
    const createSubmission = useMutation({
      mutationFn: (values: FeedbackRequest) => read<{submission: FeedbackSubmission}>(api.feedback.$post({json: {...values, packageKey: 'standard'}})),
      onSuccess: async () => {
        form.reset();
        setSelectedHosts([]);
        setHostError(null);
        setFormError(null);
        await queryClient.invalidateQueries({queryKey: ['feedback']});
      },
      onError: error => setFormError(errorMessage(error, 'The submission could not be saved.')),
    });
    const submit = form.submit((values: FeedbackValues) => {
      if (selectedHosts.length < 1 || selectedHosts.length > 3) {
        setHostError('Choose between 1 and 3 hosts for feedback.');
        return;
      }
      setFormError(null);
      createSubmission.mutate({...values, hostProfileIds: selectedHosts});
    });
    return (
      <div className="portal-page portal-feedback-page">
        <div className="portal-page-heading"><div><p className="portal-eyebrow">Workspace / 02</p><h2>Feedback Machine</h2><p>Send in work and give a reviewer the context they need to give useful feedback.</p></div></div>
        {feedbackTab === 'home' && <section className="portal-feedback-home portal-editorial-card portal-editorial-card-orange">
          <p className="portal-eyebrow">A considered review</p>
          <h3>Bring a work-in-progress. Leave with a clearer next move.</h3>
          <p>Feedback Machine connects you with an experienced host for focused, practical feedback on work you are developing.</p>
          <div className="portal-feedback-home-actions"><p>Choose a host, share your work and tell them what you want to improve after checkout.</p></div>
        </section>}
        {feedbackTab === 'request' && <div className="portal-feedback-layout">
          <section className="portal-editorial-card portal-editorial-card-orange">
            <p className="portal-eyebrow">A considered review</p>
            <h3>Bring a work-in-progress. Leave with a clearer next move.</h3>
            <p>Feedback Machine is a paid review service. Your request is saved as awaiting payment so checkout can be connected when the service is ready.</p>
            <span className="portal-status-pill">Payment required before review</span>
          </section>
          <section className="portal-form-card">
            <div className="portal-card-heading"><div><p className="portal-eyebrow">New request</p><h3>Submit your work</h3></div><span className="portal-card-number">01</span></div>
            {formError && <p className="portal-notice portal-notice-error">{formError}</p>}
            <form noValidate onSubmit={submit as (event: any) => void}>
              <fieldset className="portal-host-field" aria-describedby={hostError ? 'feedback-host-error' : undefined}>
                <legend>Choose your host{selectedHosts.length ? ` (${selectedHosts.length}/3)` : ''}</legend>
                <p className="field-hint">Select one to three admins you would like feedback from.</p>
                {hosts.isPending && <p className="portal-muted">Loading hosts…</p>}
                {hosts.error && <p className="field-error">{errorMessage(hosts.error, 'Hosts could not be loaded.')}</p>}
                {hosts.isSuccess && adminHosts.length === 0 && <p className="portal-muted">No admins are available as hosts yet.</p>}
                <div className="portal-host-grid">
                  {adminHosts.map(member => <label className="portal-host-option" key={member.id}>
                    <input type="checkbox" checked={selectedHosts.includes(member.id)} disabled={!selectedHosts.includes(member.id) && selectedHosts.length >= 3} onChange={() => { setHostError(null); setSelectedHosts(current => current.includes(member.id) ? current.filter(id => id !== member.id) : [...current, member.id]); }} />
                    {member.avatar ? <img src={member.avatar} alt="" width={44} height={44} /> : <span className="portal-host-avatar" aria-hidden="true">{initials(member.name)}</span>}
                    <span className="portal-host-details"><strong>{member.name}</strong><small>{member.role ?? 'Admin'}</small></span>
                    <span className="portal-host-check" aria-hidden="true">✓</span>
                  </label>)}
                </div>
                {hostError && <p className="field-error" id="feedback-host-error" role="alert">{hostError}</p>}
              </fieldset>
              <Field id="f-title" label="Work title" error={form.error('title')}>
                <input {...form.field('title')} type="text" />
              </Field>
              <Field id="f-workUrl" label="Work link" hint="Use a shareable https:// link." error={form.error('workUrl')}>
                <input {...form.field('workUrl')} type="url" />
              </Field>
              <Field id="f-brief" label="What would you like feedback on?" hint="Share the context, question, or decision you want the reviewer to focus on." error={form.error('brief')}>
                <textarea {...form.field('brief')} rows={6} />
              </Field>
              <Button type="submit" pending={createSubmission.isPending} pendingLabel="Saving request…">Save request</Button>
            </form>
          </section>
        </div>}
        {feedbackTab === 'history' && <section className="portal-feedback-history">
          <div className="portal-section-heading"><div><p className="portal-eyebrow">Your requests</p><h3>Submission history</h3></div><span className="portal-section-rule" aria-hidden="true"/></div>
          {submissions.error && <ErrorNote error={submissions.error}/>}
          {submissions.isPending && <p className="portal-muted">Loading requests…</p>}
          {submissions.data?.submissions.length === 0 && <div className="portal-empty"><p>Your saved requests will appear here.</p></div>}
          {!!submissions.data?.submissions.length && <ul className="portal-feedback-list">{submissions.data.submissions.map(item => <li key={item.id}><div><span className="portal-feedback-index">{String(item.id).padStart(2, '0')}</span><h3>{item.title}</h3><a href={item.workUrl} target="_blank" rel="noreferrer">Open work ↗</a><small>{item.hostProfileIds.length} host{item.hostProfileIds.length === 1 ? '' : 's'} selected</small></div><span className="portal-status-pill">{item.paymentStatus.replace('_', ' ')}</span></li>)}</ul>}
        </section>}
      </div>
    );
}

const feedbackRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/feedback',
  component: FeedbackMachine,
});

const feedbackRequestRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/feedback/request',
  component: FeedbackMachine,
});

const feedbackHistoryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/feedback/history',
  component: FeedbackMachine,
});

const VERIFIED_BADGE = <svg className="portal-verified" viewBox="0 0 24 24" width="16" height="16" role="img" aria-label="Host"><path fill="currentColor" d="M12 1.5l2.6 1.9 3.2-.1 1 3.1 2.6 1.9-1 3.1 1 3.1-2.6 1.9-1 3.1-3.2-.1L12 22.5l-2.6-1.9-3.2.1-1-3.1-2.6-1.9 1-3.1-1-3.1 2.6-1.9 1-3.1 3.2.1z"/><path d="M7.8 12.3l2.8 2.8 5.6-5.8" fill="none" stroke="#17191c" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>;

const sentAgo = (iso: string) => {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
};

/** The newest host note for this member (or for everyone). Hidden when there is none. */
function HostNoteCard() {
  const latest = useQuery({queryKey: ['host-note-latest'], queryFn: () => read<{note: HostNote | null}>(api['host-notes'].latest.$get())});
  const note = latest.data?.note;
  if (latest.isPending) return <section className="portal-dash-card portal-host-message portal-host-message-loading" aria-busy="true"><span className="sr-only">Loading your host’s note…</span></section>;
  if (!note) return null;
  return (
    <section className="portal-dash-card portal-host-message" aria-label="A note from your host">
      {note.authorAvatar ? <img className="portal-host-message-avatar" src={note.authorAvatar} alt="" width="56" height="56" /> : <span className="portal-host-message-avatar portal-host-message-initials" aria-hidden="true">{initials(note.authorName)}</span>}
      <div className="portal-host-message-body">
        <p className="portal-host-message-name">{note.authorName} {VERIFIED_BADGE}<span className="portal-host-message-time">{sentAgo(note.createdAt)}</span></p>
        <p className="portal-host-message-copy">{note.message}</p>
      </div>
      {note.authorSlug && <a className="portal-pill-button" href={`/profile/${encodeURIComponent(note.authorSlug)}`}><span>Respond</span><span aria-hidden="true">↗</span></a>}
    </section>
  );
}

// ----------------------------------------------------------------- goals --

/** Mirror the limits in `src/server/routes/goals.ts` (the server checks again). */
const GOAL_TITLE_MAX = 80;
const MILESTONE_TITLE_MAX = 120;
const MILESTONE_COUNT_MAX = 3;

/**
 * Tail lengths of the gauge's pulse (pathLength units): 18 faint dashes, packed
 * towards the head (lengths grow with the square), so the brightness piles up
 * at the front and the tail thins out quickly behind it.
 */
const PULSE_TAIL = Array.from({length: 18}, (_, index) => Math.round(18 * ((index + 1) / 18) ** 2 * 100) / 100);

/**
 * The gauge's orange fill, `end` long (pathLength units): solid, then its last
 * stretch fades out to nothing in FADE_STEPS slices of falling opacity.
 */
const FADE_STEPS = 16;
function GaugeArc({end, className}: {end: number; className: string}) {
  const fade = Math.min(18, end * 0.6);
  const solid = end - fade;
  const slice = fade / FADE_STEPS;
  return <g className={className}>
    {/* A dot-length dash with a round cap: the fill's rounded start, matching the track's. */}
    <circle className="portal-goal-ring-cap" cx="60" cy="60" r="52" pathLength={100} strokeDasharray="0.001 200" />
    {solid > 0 && <circle cx="60" cy="60" r="52" pathLength={100} strokeDasharray={`${solid} 200`} />}
    {Array.from({length: FADE_STEPS}, (_, i) => <circle key={i} cx="60" cy="60" r="52" pathLength={100}
      strokeDasharray={`${slice + 0.05} 200`} strokeDashoffset={-(solid + i * slice)} opacity={1 - (i + 0.5) / FADE_STEPS} />)}
  </g>;
}

/** The overall percentage: the average of the goals' progress. */
const averageOf = (goals: MemberGoal[]) => goals.length ? Math.round(goals.reduce((sum, goal) => sum + goal.progress, 0) / goals.length) : 0;
const doneOf = (goal: MemberGoal) => goal.milestones.filter(m => m.status === 'done').length;
const stepsLabel = (goal: MemberGoal) => goal.milestones.length ? `${doneOf(goal)} of ${goal.milestones.length} milestones` : 'No milestones yet';
const linesOf = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean);

/** The 270° gauge: the arc starts bottom left and fills clockwise over the top to bottom right. */
function GoalRing({percent, label}: {percent: number; label: string}) {
  return (
    <div className="portal-goal-ring" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={label}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="portal-goal-ring-track" cx="60" cy="60" r="52" pathLength={100} strokeDasharray="75 100" />
        {percent > 0 && <GaugeArc end={percent * 0.75} className="portal-goal-ring-value" />}
        {/* The "liquid" pulse: it surges along the filled arc, hits its end and falls
            back, every 8 s. Many overlapping faint dashes make one smooth gradient tail. */}
        {percent > 0 && <g className="portal-goal-pulse" style={{'--goal-end': percent * 0.75} as CSSProperties}>
          {PULSE_TAIL.map(length => <circle key={length} cx="60" cy="60" r="52" pathLength={100} strokeDasharray={`${length} 200`} style={{'--pulse-length': length} as CSSProperties} />)}
        </g>}
      </svg>
      <div className="portal-goal-ring-center">
        <strong>{percent}<span className="portal-goal-ring-unit">%</span></strong>
      </div>
    </div>
  );
}

/** A milestone's status mark: an empty ring (to do), a ring with a dot (awaiting a host), or a filled tick (confirmed). */
function MilestoneMark({status}: {status: GoalMilestone['status']}) {
  return <span className={`portal-milestone-mark is-${status}`} aria-hidden="true">{status === 'done' ? '✓' : null}</span>;
}
const STATUS_TEXT = {todo: 'To do', claimed: 'Awaiting host', done: 'Confirmed'} as const;

/** "12 days left"; a goal past its date shows "0 days left" (it is simply behind). */
const daysLabel = (days: number) => days <= 0 ? '0 days left' : `${days} day${days === 1 ? '' : 's'} left`;

/** The pace dot: slow-pulsing blue while on track, fast-pulsing red when behind. */
function PaceDot({pace}: {pace: MemberGoal['pace']}) {
  if (pace !== 'on_track' && pace !== 'behind') return null;
  const text = pace === 'on_track' ? 'On track' : 'Behind';
  return <span className={`portal-pace-dot is-${pace}`} title={text}><span className="sr-only">{text}</span></span>;
}

/** A goal's summary: title and %, the bar, then milestones done, days left and the pace dot. */
function GoalSummary({goal, chevron}: {goal: MemberGoal; chevron?: boolean}) {
  return <>
    <span className="portal-goal-slider-head">
      <span className="portal-goal-title">{goal.title}</span>
      <span className="portal-goal-percent">{goal.progress}%{chevron && <span className="portal-goal-chevron" aria-hidden="true">›</span>}</span>
    </span>
    <span className="portal-goal-bar" aria-hidden="true"><span style={{width: `${goal.progress}%`}} /></span>
    <span className="portal-goal-meta">
      <span className="portal-goal-steps">{stepsLabel(goal)}{goal.pace !== 'done' && goal.daysLeft !== null && <> · {daysLabel(goal.daysLeft)}</>}</span>
      <PaceDot pace={goal.pace} />
    </span>
  </>;
}

/**
 * One goal on the member's card. Opening it lays a panel OVER the goal list
 * (the list keeps its size, so nothing below moves): the summary on top, its
 * milestone checklist under it. The list is sized to the tallest goal's panel
 * (see `useStackHeight`), so no panel ever scrolls. The summary or Escape
 * closes it and focus returns to the goal. The member marks
 * a milestone done; it shows "Awaiting host" (with Undo) until a host confirms it.
 */
function GoalItem({goal, open, onToggle}: {goal: MemberGoal; open: boolean; onToggle: () => void}) {
  const id = `goal-${goal.position}-milestones`;
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) closeRef.current?.focus();
    if (!open && wasOpen.current && (document.activeElement === document.body || closeRef.current?.closest('.portal-goal-overlay')?.contains(document.activeElement))) toggleRef.current?.focus();
    wasOpen.current = open;
  }, [open]);
  return (
    <li className="portal-goal-item">
      <button ref={toggleRef} type="button" className="portal-goal-toggle" aria-expanded={open} aria-controls={id} onClick={onToggle} tabIndex={open ? -1 : undefined}>
        <GoalSummary goal={goal} chevron />
      </button>
      {/* Every goal's panel is always rendered (hidden and inert unless open), so the
          card can measure the tallest one and size the list to fit it. */}
      <div className={`portal-goal-overlay${open ? ' is-open' : ''}`} id={id} role="region" aria-label={`${goal.title}: milestones`} aria-hidden={!open} inert={!open}
        onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onToggle(); } }}>
        <div className="portal-goal-overlay-inner">
          <button ref={closeRef} type="button" className="portal-goal-toggle" aria-expanded="true" aria-label={`Close ${goal.title}`} onClick={onToggle}>
            <GoalSummary goal={goal} chevron />
          </button>
          <ul className="portal-milestones" aria-label={`Milestones for ${goal.title}`}>
            {goal.milestones.length === 0 && <li className="portal-muted portal-milestones-none">Your host will add the steps for this goal.</li>}
            {goal.milestones.map(milestone => <MemberMilestone key={milestone.id} milestone={milestone} />)}
          </ul>
        </div>
      </div>
    </li>
  );
}

function MemberMilestone({milestone}: {milestone: GoalMilestone}) {
  const queryClient = useQueryClient();
  const act = useMutation({
    mutationFn: (claim: boolean) => {
      const route = api.goals.milestones[':id'].claim;
      const param = {param: {id: String(milestone.id)}};
      return read<{goals: MemberGoal[]}>(claim ? route.$post(param) : route.$delete(param));
    },
    onSuccess: data => queryClient.setQueryData(goalsKey, data),
  });
  return (
    <li className={`portal-milestone is-${milestone.status}`} aria-busy={act.isPending || undefined}>
      <MilestoneMark status={milestone.status} />
      <span className="portal-milestone-body">
        <span className="portal-milestone-title">{milestone.title}</span>
        <span className="portal-milestone-status">{milestone.status === 'done' && milestone.confirmedByName ? `Confirmed by ${milestone.confirmedByName}` : STATUS_TEXT[milestone.status]}</span>
        {act.error && <span className="field-error" role="alert">{errorMessage(act.error)}</span>}
      </span>
      {milestone.status === 'todo' && <Button variant="link" size="sm" className="portal-milestone-action" pending={act.isPending} pendingLabel="Saving…" onClick={() => { act.reset(); act.mutate(true); }}>Mark done</Button>}
      {milestone.status === 'claimed' && <Button variant="link" size="sm" className="portal-milestone-action" pending={act.isPending} pendingLabel="Undoing…" onClick={() => { act.reset(); act.mutate(false); }}>Undo</Button>}
    </li>
  );
}

const goalsKey = ['goals'] as const;

/**
 * Keeps the goal list at least as tall as the tallest goal's open panel, so a
 * panel never scrolls and opening or closing one never changes the card's size.
 * Measures each panel's content (not the panel, which stretches to the list)
 * and re-measures whenever one changes size: new milestones, wrapping, resize.
 */
function useStackHeight(goals: MemberGoal[]) {
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const stack = ref.current;
    if (!stack) return;
    const inners = [...stack.querySelectorAll<HTMLElement>('.portal-goal-overlay-inner')];
    const fit = () => { stack.style.minHeight = `${Math.ceil(Math.max(0, ...inners.map(inner => inner.offsetHeight)))}px`; };
    fit();
    const observer = new ResizeObserver(fit);
    inners.forEach(inner => observer.observe(inner));
    return () => observer.disconnect();
  }, [goals]);
  return ref;
}

/**
 * The member's progress: the goals they agreed with a host, an overall ring
 * (the goals' average) and one expandable goal each, with its milestones. A
 * goal's % counts only the milestones a host has confirmed.
 */
function GoalsCard() {
  const goals = useQuery({queryKey: goalsKey, queryFn: () => read<{goals: MemberGoal[]}>(api.goals.$get())});
  const list = goals.data?.goals ?? [];
  const percent = averageOf(list);
  const agreedBy = list.find(goal => goal.agreedByName)?.agreedByName;
  // At most one goal open at a time; its panel covers the list until closed.
  const [shown, setShown] = useState<number | null>(null);
  const stackRef = useStackHeight(list);
  return (
    <section className="portal-dash-card portal-goals" aria-labelledby="goals-heading">
      <div className="portal-dash-card-head">
        <div><h3 id="goals-heading">Your progress</h3><p>{agreedBy ? `Goals agreed with ${agreedBy}` : 'Goals you agree with your host'}</p></div>
      </div>
      {goals.isPending && <div className="portal-goals-loading" aria-busy="true"><span className="sr-only">Loading your goals…</span></div>}
      {goals.error && <ErrorNote error={goals.error}/>}
      {goals.isSuccess && <div className="portal-goals-body">
        <div className="portal-goal-ring-wrap"><GoalRing percent={percent} label="Overall goal progress" /></div>
        <div className="portal-goals-main">
          {list.length === 0 ? <div className="portal-dash-empty portal-goals-empty">
            <p>Your goals are set together with a host. Once you have agreed them, your host adds them here, broken into small milestones.</p>
          </div> : <ul ref={stackRef} className="portal-goal-sliders portal-goal-stack" aria-label="Your goals" data-open={shown !== null || undefined}>
            {list.map(goal => <GoalItem key={goal.position} goal={goal} open={shown === goal.position} onToggle={() => setShown(shown === goal.position ? null : goal.position)} />)}
          </ul>}
        </div>
      </div>}
    </section>
  );
}

// ---------------------------------------------------- member goals (host) --

type GoalValues = {goal1: string; milestones1: string; due1: string; goal2: string; milestones2: string; due2: string; goal3: string; milestones3: string; due3: string};
const EMPTY_GOALS: GoalValues = {goal1: '', milestones1: '', due1: '', goal2: '', milestones2: '', due2: '', goal3: '', milestones3: '', due3: ''};
const dueRule = rules.pattern(/^\d{4}-\d{2}-\d{2}$/, 'Use a real date, like 2027-03-31.');
/** Today as `YYYY-MM-DD` in UTC, like the server's check. */
const todayIso = () => new Date().toISOString().slice(0, 10);
const goalTitleRule = rules.maxLength(GOAL_TITLE_MAX, `Keep each goal to ${GOAL_TITLE_MAX} characters or fewer.`);
const milestonesRule: Rule = value => {
  const lines = linesOf(value);
  if (lines.length > MILESTONE_COUNT_MAX) return `Use at most ${MILESTONE_COUNT_MAX} milestones, one per line (this has ${lines.length}).`;
  const long = lines.findIndex(line => line.length > MILESTONE_TITLE_MAX);
  if (long >= 0) return `Milestone ${long + 1} is too long: keep each one to ${MILESTONE_TITLE_MAX} characters or fewer.`;
  return null;
};
const goalRules = {
  goal1: [rules.required('Write the first goal.'), goalTitleRule], milestones1: [milestonesRule], due1: [rules.required('Set the date you agreed for this goal.'), dueRule],
  goal2: [goalTitleRule], milestones2: [milestonesRule], due2: [dueRule],
  goal3: [goalTitleRule], milestones3: [milestonesRule], due3: [dueRule],
};
const SLOTS = [1, 2, 3] as const;
const valuesOf = (goals: MemberGoal[]): GoalValues => ({
  goal1: goals[0]?.title ?? '', milestones1: goals[0]?.milestones.map(m => m.title).join('\n') ?? '', due1: goals[0]?.dueDate ?? '',
  goal2: goals[1]?.title ?? '', milestones2: goals[1]?.milestones.map(m => m.title).join('\n') ?? '', due2: goals[1]?.dueDate ?? '',
  goal3: goals[2]?.title ?? '', milestones3: goals[2]?.milestones.map(m => m.title).join('\n') ?? '', due3: goals[2]?.dueDate ?? '',
});
type MemberGoals = {member: Member; goals: MemberGoal[]};
const memberGoalsKey = (slug: string) => ['member-goals', slug] as const;

/**
 * One milestone on the host's screen, with what the host can do: confirm it
 * (it then counts), send a claimed one back ("Not yet"), or reopen a confirmed
 * one. Only this row is busy while it saves.
 */
function HostMilestone({milestone, slug}: {milestone: GoalMilestone; slug: string}) {
  const queryClient = useQueryClient();
  const [action, setAction] = useState<'confirm' | 'reopen' | null>(null);
  const act = useMutation({
    mutationFn: (kind: 'confirm' | 'reopen') => {
      const route = api.goals.members[':slug'].milestones[':id'];
      const param = {param: {slug, id: String(milestone.id)}};
      return read<MemberGoals>(kind === 'confirm' ? route.confirm.$post(param) : route.reopen.$post(param));
    },
    onSuccess: data => queryClient.setQueryData(memberGoalsKey(slug), data),
    onSettled: () => setAction(null),
  });
  const run = (kind: 'confirm' | 'reopen') => { setAction(kind); act.reset(); act.mutate(kind); };
  return (
    <li className={`portal-milestone is-${milestone.status}`} aria-busy={act.isPending || undefined}>
      <MilestoneMark status={milestone.status} />
      <span className="portal-milestone-body">
        <span className="portal-milestone-title">{milestone.title}</span>
        <span className="portal-milestone-status">{milestone.status === 'claimed' ? 'Member says done' : milestone.status === 'done' && milestone.confirmedByName ? `Confirmed by ${milestone.confirmedByName}` : STATUS_TEXT[milestone.status]}</span>
        {act.error && <span className="field-error" role="alert">{errorMessage(act.error)}</span>}
      </span>
      <span className="portal-milestone-actions">
        {milestone.status !== 'done' && <Button variant="link" size="sm" className="portal-milestone-action" pending={act.isPending && action === 'confirm'} pendingLabel="Confirming…" disabled={act.isPending} onClick={() => run('confirm')}>{milestone.status === 'claimed' ? 'Confirm' : 'Mark done'}</Button>}
        {milestone.status !== 'todo' && <Button variant="link" size="sm" className="portal-milestone-action is-quiet" pending={act.isPending && action === 'reopen'} pendingLabel="Reopening…" disabled={act.isPending} onClick={() => run('reopen')}>{milestone.status === 'claimed' ? 'Not yet' : 'Reopen'}</Button>}
      </span>
    </li>
  );
}

/** Hosts: find a member, set the goals and milestones you agreed, and confirm what they have done. */
function MemberGoalsScreen() {
  const me = useMe();
  const queryClient = useQueryClient();
  const [member, setMember] = useState<Member | null>(null);
  const [search, setSearch] = useState('');
  const term = search.trim();
  const members = useQuery({
    queryKey: ['members', term],
    queryFn: () => read<{members: Member[]; nextCursor: string | null}>(api.members.$get({query: {cursor: undefined, search: term}})),
    enabled: !member && term.length > 0,
    staleTime: 60_000,
  });
  const slug = member?.slug ?? '';
  const current = useQuery({
    queryKey: memberGoalsKey(slug),
    queryFn: () => read<MemberGoals>(api.goals.members[':slug'].$get({param: {slug}})),
    enabled: !!member && !!me.data?.abilities.manageGoals,
  });
  const goals = current.data?.goals ?? [];
  const awaiting = goals.reduce((sum, goal) => sum + goal.milestones.filter(m => m.status === 'claimed').length, 0);

  const form = useForm<GoalValues>(EMPTY_GOALS, goalRules);
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Fill the form with the member's agreed goals whenever they load (or another member is picked).
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!current.data || loadedFor.current === slug) return;
    loadedFor.current = slug;
    form.reset(valuesOf(current.data.goals));
  }, [current.data, slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = useMutation({
    mutationFn: (json: {goals: {title: string; milestones: string[]; dueDate: string}[]}) => read<MemberGoals>(api.goals.members[':slug'].$put({param: {slug}, json})),
    onSuccess: data => {
      queryClient.setQueryData(memberGoalsKey(slug), data);
      form.reset(valuesOf(data.goals));
      setSaved(true);
    },
    onError: error => setFormError(errorMessage(error, 'The goals could not be saved. Please try again.')),
  });
  const submit = form.submit(values => {
    setFormError(null);
    setSaved(false);
    // Milestones need a goal to belong to (the server says the same).
    const orphan = SLOTS.find(n => !values[`goal${n}`].trim() && linesOf(values[`milestones${n}`]).length);
    if (orphan) {
      form.setServerErrors({[`goal${orphan}`]: 'Give this goal a title, or clear its milestones.'});
      document.getElementById(`f-goal${orphan}`)?.focus();
      return;
    }
    // Every goal needs its agreed date; a new or changed date cannot be in the past (the server says the same).
    const saved = new Map(goals.map(goal => [goal.title, goal.dueDate]));
    const dateProblem = SLOTS.map(n => {
      const title = values[`goal${n}`].trim();
      const due = values[`due${n}`].trim();
      if (!title) return null;
      if (!due) return {n, message: 'Set the date you agreed for this goal.'};
      if (due < todayIso() && saved.get(title) !== due) return {n, message: 'Pick today or a later date.'};
      return null;
    }).find(Boolean);
    if (dateProblem) {
      form.setServerErrors({[`due${dateProblem.n}`]: dateProblem.message});
      document.getElementById(`f-due${dateProblem.n}`)?.focus();
      return;
    }
    save.mutate({goals: SLOTS.map(n => ({title: values[`goal${n}`].trim(), milestones: linesOf(values[`milestones${n}`]), dueDate: values[`due${n}`].trim()}))});
  });
  const pick = (next: Member | null) => {
    setMember(next);
    setSearch('');
    setSaved(false);
    setFormError(null);
    loadedFor.current = null;
    form.reset(EMPTY_GOALS);
  };

  if (me.data && !me.data.abilities.manageGoals) {
    return <div className="portal-empty"><h2>Hosts only</h2><p>Only community hosts can set members’ goals.</p><Link className="portal-pill-button portal-pill-button-solid" to="/"><span>Back to overview</span><span aria-hidden="true">↗</span></Link></div>;
  }
  return (
    <div className="portal-page portal-member-goals">
      <div className="portal-page-heading"><div><h2>Member goals</h2><p>Set the goals you agreed with a member, each with a date and broken into small milestones. Members mark milestones done; they count once you confirm them.</p></div></div>
      <div className="portal-host-notes-layout">
        <section className="portal-form-card">
          <div className="portal-card-heading"><div><h3>{member ? member.name : 'Choose a member'}</h3></div></div>
          {member ? <div className="portal-recipient">
            {member.avatar ? <img src={member.avatar} alt="" width={32} height={32} /> : <span className="portal-host-avatar" aria-hidden="true">{initials(member.name)}</span>}
            <strong>{member.name}</strong>
            <Button variant="link" size="sm" disabled={save.isPending} onClick={() => pick(null)}>Change</Button>
          </div> : <div className="field">
            <label htmlFor="member-goals-search">Member</label>
            <input id="member-goals-search" type="text" autoComplete="off" placeholder="Start typing a name" value={search} aria-describedby="member-goals-search-hint" onChange={event => setSearch(event.target.value)} />
            <p className="field-hint" id="member-goals-search-hint">Search by the member’s display name.</p>
            {term && <ul className="portal-member-results" aria-label="Matching members">
              {members.isPending && <li className="portal-muted">Searching…</li>}
              {members.error && <li className="field-error">{errorMessage(members.error, 'Members could not be loaded.')}</li>}
              {members.data?.members.length === 0 && <li className="portal-muted">No member’s name starts with “{term}”.</li>}
              {members.data?.members.slice(0, 6).map(item => <li key={item.id}><button type="button" onClick={() => pick(item)}>
                {item.avatar ? <img src={item.avatar} alt="" width={28} height={28} /> : <span className="portal-host-avatar" aria-hidden="true">{initials(item.name)}</span>}
                <span>{item.name}</span>{item.role && <small>{item.role}</small>}
              </button></li>)}
            </ul>}
          </div>}
          {member && current.isPending && <p className="portal-muted">Loading their goals…</p>}
          {member && current.error && <ErrorNote error={current.error}/>}
          {member && current.isSuccess && <form className="portal-goals-form" noValidate onSubmit={submit as (event: any) => void}>
            {formError && <p className="portal-notice portal-notice-error" role="alert">{formError}</p>}
            {saved && <p className="portal-notice" role="status">Goals saved. {member.name} can see them now.</p>}
            {SLOTS.map(n => <fieldset key={n} className="portal-goal-fieldset">
              <legend>Goal {n}{n > 1 && <span className="muted"> (optional)</span>}</legend>
              <Field id={`f-goal${n}`} label="Goal" hint={n === 1 ? 'Use the wording you agreed together.' : undefined} error={form.error(`goal${n}`)}>
                <input {...form.field(`goal${n}`)} type="text" placeholder={['Finish my sound design showreel', 'Build a 50-sound sample pack', 'Sound a short game trailer'][n - 1]} disabled={save.isPending} />
              </Field>
              <Field id={`f-due${n}`} label="Agreed by" hint={n === 1 ? 'The date you agreed to reach this goal by.' : undefined} error={form.error(`due${n}`)}>
                <input {...form.field(`due${n}`)} type="date" min={todayIso()} disabled={save.isPending} />
              </Field>
              <Field id={`f-milestones${n}`} label="Milestones" optional hint={`One small, actionable step per line, up to ${MILESTONE_COUNT_MAX}. Keeping a step’s wording keeps whether it is done.`} error={form.error(`milestones${n}`)}>
                <textarea {...form.field(`milestones${n}`)} rows={4} placeholder={'Pick my 5 strongest clips\nRe-sound a 60-second film scene\nGet feedback on the final mix'} disabled={save.isPending} />
              </Field>
            </fieldset>)}
            <Button type="submit" pending={save.isPending} pendingLabel="Saving…">{goals.length ? 'Update goals' : 'Set goals'}</Button>
          </form>}
        </section>
        <section className="portal-dash-card portal-goals">
          <div className="portal-dash-card-head"><div><h3>Progress</h3><p>{!member ? 'Choose a member to see their progress.' : awaiting ? `${awaiting} milestone${awaiting === 1 ? '' : 's'} awaiting your confirmation` : 'Confirm milestones as the member completes them.'}</p></div></div>
          {member && current.isSuccess && (goals.length === 0
            ? <div className="portal-dash-empty"><p>No goals yet. Set the goals and milestones you agreed, then confirm them here.</p></div>
            : <div className="portal-goals-body">
              <div className="portal-goal-ring-wrap"><GoalRing percent={averageOf(goals)} label={`${member.name}’s overall goal progress`} /></div>
              <div className="portal-goals-main"><ul className="portal-goal-sliders" aria-label={`${member.name}’s goals`}>
                {goals.map(goal => <li key={goal.position} className="portal-goal-item">
                  <div className="portal-goal-toggle is-static"><GoalSummary goal={goal} /></div>
                  <ul className="portal-milestones" aria-label={`Milestones for ${goal.title}`}>
                    {goal.milestones.length === 0 && <li className="portal-muted portal-milestones-none">No milestones yet. Add them in the form.</li>}
                    {goal.milestones.map(milestone => <HostMilestone key={milestone.id} milestone={milestone} slug={slug} />)}
                  </ul>
                </li>)}
              </ul></div>
            </div>)}
        </section>
      </div>
    </div>
  );
}

const memberGoalsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/member-goals',
  component: MemberGoalsScreen,
});

// ------------------------------------------------------------ host notes --

type NoteValues = {message: string};
const noteRules = {message: [rules.required('Write a message for the member.'), rules.maxLength(HOST_NOTE_MAX, `Keep the message to ${HOST_NOTE_MAX} characters or fewer.`)]};

function HostNotes() {
  const queryClient = useQueryClient();
  const me = useMe();
  const form = useForm<NoteValues>({message: ''}, noteRules);
  const [audience, setAudience] = useState<'everyone' | 'member'>('member');
  const [recipient, setRecipient] = useState<Member | null>(null);
  const [recipientError, setRecipientError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [rowError, setRowError] = useState<{id: number; message: string} | null>(null);
  const term = search.trim();
  const members = useQuery({
    queryKey: ['members', term],
    queryFn: () => read<{members: Member[]; nextCursor: string | null}>(api.members.$get({query: {cursor: undefined, search: term}})),
    enabled: audience === 'member' && !recipient && term.length > 0,
    staleTime: 60_000,
  });
  const notes = useInfiniteQuery({
    queryKey: ['host-notes'],
    initialPageParam: undefined as number | undefined,
    queryFn: ({pageParam}) => read<{notes: HostNote[]; nextBefore: number | null}>(api['host-notes'].$get({query: {before: pageParam}})),
    getNextPageParam: last => last.nextBefore ?? undefined,
    enabled: !!me.data?.abilities.manageHostNotes,
  });
  const send = useMutation({
    mutationFn: (json: {message: string; recipientSlug: string | null}) => read<{note: HostNote}>(api['host-notes'].$post({json})),
    onSuccess: async ({note}) => {
      form.reset();
      setRecipient(null);
      setSearch('');
      setFormError(null);
      setSent(note.recipientName ? `Note sent to ${note.recipientName}.` : 'Note sent to every member.');
      await Promise.all([queryClient.invalidateQueries({queryKey: ['host-notes']}), queryClient.invalidateQueries({queryKey: ['host-note-latest']})]);
    },
    onError: error => {
      const message = errorMessage(error, 'The note could not be sent. Please try again.');
      if (/member|recipient/i.test(message)) setRecipientError(message);
      else if (/message/i.test(message)) form.setServerErrors({message});
      else setFormError(message);
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => read<{ok: boolean}>(api['host-notes'][':id'].$delete({param: {id: String(id)}})),
    onMutate: id => { setBusyId(id); setRowError(null); },
    onSuccess: async () => {
      await Promise.all([queryClient.invalidateQueries({queryKey: ['host-notes']}), queryClient.invalidateQueries({queryKey: ['host-note-latest']})]);
    },
    onError: (error, id) => setRowError({id, message: errorMessage(error, 'The note could not be removed.')}),
    onSettled: () => setBusyId(null),
  });
  const submit = form.submit(values => {
    setSent(null);
    if (audience === 'member' && !recipient) {
      setRecipientError('Choose the member this note is for, or send it to everyone.');
      document.getElementById('host-note-search')?.focus();
      return;
    }
    setFormError(null);
    send.mutate({message: values.message, recipientSlug: audience === 'member' ? recipient!.slug : null});
  });

  if (me.data && !me.data.abilities.manageHostNotes) {
    return <div className="portal-empty"><h2>Hosts only</h2><p>Only community hosts can write host notes.</p><Link className="portal-pill-button portal-pill-button-solid" to="/"><span>Back to overview</span><span aria-hidden="true">↗</span></Link></div>;
  }
  const list = notes.data?.pages.flatMap(page => page.notes) ?? [];
  const length = form.values.message.trim().length;
  return (
    <div className="portal-page portal-host-notes">
      <div className="portal-page-heading"><div><h2>Host notes</h2><p>Write a short, personal note. It shows at the top of the member’s dashboard until you send them a newer one.</p></div></div>
      <div className="portal-host-notes-layout">
        <section className="portal-form-card">
          <div className="portal-card-heading"><div><h3>New note</h3></div></div>
          {formError && <p className="portal-notice portal-notice-error" role="alert">{formError}</p>}
          {sent && <p className="portal-notice" role="status">{sent}</p>}
          <form noValidate onSubmit={submit as (event: any) => void}>
            <fieldset className="portal-host-field" aria-describedby={recipientError ? 'host-note-recipient-error' : undefined}>
              <legend>Send to</legend>
              <div className="portal-segmented">
                <label><input type="radio" name="audience" checked={audience === 'member'} disabled={send.isPending} onChange={() => { setAudience('member'); setRecipientError(null); }} /><span>One member</span></label>
                <label><input type="radio" name="audience" checked={audience === 'everyone'} disabled={send.isPending} onChange={() => { setAudience('everyone'); setRecipientError(null); }} /><span>Every member</span></label>
              </div>
              {audience === 'member' && (recipient ? <div className="portal-recipient">
                {recipient.avatar ? <img src={recipient.avatar} alt="" width={32} height={32} /> : <span className="portal-host-avatar" aria-hidden="true">{initials(recipient.name)}</span>}
                <strong>{recipient.name}</strong>
                <Button variant="link" size="sm" disabled={send.isPending} onClick={() => { setRecipient(null); setSearch(''); }}>Change</Button>
              </div> : <div className="field" data-invalid={recipientError ? '' : undefined}>
                <label htmlFor="host-note-search">Member</label>
                <input id="host-note-search" type="text" autoComplete="off" placeholder="Start typing a name" value={search} aria-invalid={recipientError ? true : undefined} aria-describedby={recipientError ? 'host-note-recipient-error' : 'host-note-search-hint'} onChange={event => { setSearch(event.target.value); setRecipientError(null); }} />
                {!recipientError && <p className="field-hint" id="host-note-search-hint">Search by the member’s display name.</p>}
                {term && <ul className="portal-member-results" aria-label="Matching members">
                  {members.isPending && <li className="portal-muted">Searching…</li>}
                  {members.error && <li className="field-error">{errorMessage(members.error, 'Members could not be loaded.')}</li>}
                  {members.data?.members.length === 0 && <li className="portal-muted">No member’s name starts with “{term}”.</li>}
                  {members.data?.members.slice(0, 6).map(member => <li key={member.id}><button type="button" onClick={() => { setRecipient(member); setRecipientError(null); }}>
                    {member.avatar ? <img src={member.avatar} alt="" width={28} height={28} /> : <span className="portal-host-avatar" aria-hidden="true">{initials(member.name)}</span>}
                    <span>{member.name}</span>{member.role && <small>{member.role}</small>}
                  </button></li>)}
                </ul>}
              </div>)}
              {recipientError && <p className="field-error" id="host-note-recipient-error" role="alert">{recipientError}</p>}
            </fieldset>
            <Field id="f-message" label="Message" hint={`${length}/${HOST_NOTE_MAX} characters. Keep it warm and personal.`} error={form.error('message')}>
              <textarea {...form.field('message')} rows={5} placeholder="Hey Sam, loved your last share. What's your next step?" />
            </Field>
            <Button type="submit" pending={send.isPending} pendingLabel="Sending…">Send note</Button>
          </form>
        </section>
        <section className="portal-dash-card">
          <div className="portal-dash-card-head"><div><h3>Sent notes</h3><p>Newest first. Removing a note brings back the one before it.</p></div></div>
          {notes.error && <ErrorNote error={notes.error}/>}
          {notes.isPending && <p className="portal-muted">Loading notes…</p>}
          {notes.isSuccess && list.length === 0 && <div className="portal-dash-empty"><p>No notes yet. Your first one will show here.</p></div>}
          {list.length > 0 && <ul className="portal-note-list">{list.map(note => <li key={note.id}>
            <div className="portal-note-main">
              <p className="portal-note-to">{note.recipientName ? <>To <strong>{note.recipientName}</strong></> : <strong>Every member</strong>} · {sentAgo(note.createdAt)} · by {note.authorName}</p>
              <p className="portal-note-text">{note.message}</p>
              {rowError?.id === note.id && <p className="field-error" role="alert">{rowError.message}</p>}
            </div>
            <div className="portal-note-actions">{confirmId === note.id || busyId === note.id ? <>
              <Button variant="danger" size="sm" pending={busyId === note.id} pendingLabel="Removing…" onClick={() => { setConfirmId(null); remove.mutate(note.id); }}>Confirm remove</Button>
              <Button variant="ghost" size="sm" disabled={busyId === note.id} onClick={() => setConfirmId(null)}>Keep</Button>
            </> : <Button variant="danger" size="sm" disabled={busyId !== null} onClick={() => setConfirmId(note.id)}>Remove</Button>}</div>
          </li>)}</ul>}
          {notes.hasNextPage && <Button variant="ghost" size="sm" pending={notes.isFetchingNextPage} pendingLabel="Loading…" onClick={() => void notes.fetchNextPage()}>Load older notes</Button>}
        </section>
      </div>
    </div>
  );
}

const hostNotesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/host-notes',
  component: HostNotes,
});

// ------------------------------------------------------------------- jobs --

const jobTypeLabel = (type: string) => type.replace('-', ' ').replace(/^\w/, c => c.toUpperCase());
const postedOn = (iso: string) => new Date(iso).toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'});

/**
 * Jobs (members only): the openings hosts post on the job board, newest first,
 * with search (as you type), type and remote filters, and "Load more" along
 * the cursor. The routes require a signed-in member too.
 */
function JobsScreen() {
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [type, setType] = useState('');
  const [remote, setRemote] = useState(false);
  // Search after a short pause in typing, not on every key.
  useEffect(() => {
    const timer = window.setTimeout(() => setTerm(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const jobs = useInfiniteQuery({
    queryKey: ['jobs', term, type, remote],
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam}) => read<JobsPage>(api.jobs.$get({query: {search: term, type, remote: remote ? '1' : '', before: pageParam}})),
    getNextPageParam: last => last.nextBefore ? String(last.nextBefore) : undefined,
  });
  const list = jobs.data?.pages.flatMap(page => page.jobs) ?? [];
  const filtered = !!(term || type || remote);
  return (
    <div className="portal-page portal-jobs">
      <div className="portal-page-heading"><div><h2>Jobs</h2><p>Openings shared by the community’s hosts, for members only.</p></div></div>
      <form className="portal-jobs-filters" role="search" noValidate onSubmit={event => { event.preventDefault(); setTerm(search.trim()); }}>
        <div className="field">
          <label htmlFor="jobs-search">Search</label>
          <input id="jobs-search" type="search" autoComplete="off" placeholder="Job title, e.g. designer" value={search} onChange={event => setSearch(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="jobs-type">Type</label>
          <select id="jobs-type" value={type} onChange={event => setType(event.target.value)}>
            <option value="">Any type</option>
            {JOB_TYPES.map(option => <option key={option} value={option}>{jobTypeLabel(option)}</option>)}
          </select>
        </div>
        <label className="portal-jobs-check"><input type="checkbox" checked={remote} onChange={event => setRemote(event.target.checked)} /> Remote only</label>
        {filtered && <Button variant="link" size="sm" onClick={() => { setSearch(''); setTerm(''); setType(''); setRemote(false); }}>Clear</Button>}
      </form>
      <section className="portal-dash-card">
        {jobs.isPending && <p className="portal-muted" aria-busy="true">Loading jobs…</p>}
        {jobs.error && <ErrorNote error={jobs.error}/>}
        {jobs.isSuccess && list.length === 0 && <div className="portal-dash-empty"><p>{filtered ? 'No jobs match these filters.' : 'No open roles right now. Check back soon.'}</p></div>}
        {list.length > 0 && <ul className="portal-job-list">
          {list.map(job => <li key={job.id}><Link className="portal-job-row" to="/jobs/$slug" params={{slug: job.slug}}>
            <span className="portal-job-main"><strong>{job.title}</strong><small>{job.company} · {job.location}</small></span>
            <span className="portal-job-tags">
              <span className="portal-job-chip">{jobTypeLabel(job.type)}</span>
              {job.remote && <span className="portal-job-chip is-remote">Remote</span>}
              <small>{postedOn(job.createdAt)}</small>
            </span>
          </Link></li>)}
        </ul>}
        {jobs.hasNextPage && <Button variant="ghost" size="sm" pending={jobs.isFetchingNextPage} pendingLabel="Loading…" onClick={() => void jobs.fetchNextPage()}>Load more jobs</Button>}
      </section>
    </div>
  );
}

/** One job (members only): its details and the Apply link (the employer's page, in a new tab). */
function JobDetailScreen() {
  const {slug} = jobDetailRoute.useParams();
  const job = useQuery({queryKey: ['job', slug], queryFn: () => read<{job: Job}>(api.jobs[':slug'].$get({param: {slug}})), retry: false});
  const data = job.data?.job;
  const paragraphs = data?.description.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean) ?? [];
  return (
    <div className="portal-page portal-jobs">
      <p className="portal-back"><Link className="portal-text-link" to="/jobs">← All jobs</Link></p>
      {job.isPending && <p className="portal-muted" aria-busy="true">Loading the job…</p>}
      {job.error && <div className="portal-empty"><h2>Job not found</h2><p>This role may have been filled or closed.</p><Link className="portal-pill-button portal-pill-button-solid" to="/jobs"><span>See open jobs</span><span aria-hidden="true">↗</span></Link></div>}
      {data && <section className="portal-dash-card portal-job-detail">
        <p className="portal-eyebrow">{data.company}</p>
        <h2>{data.title}</h2>
        <p className="portal-job-tags">
          <span className="portal-job-chip">{jobTypeLabel(data.type)}</span>
          {data.remote && <span className="portal-job-chip is-remote">Remote</span>}
          <small>{data.location} · Posted {postedOn(data.createdAt)}</small>
        </p>
        <div className="portal-job-description">{paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>
        <a className="portal-pill-button portal-pill-button-solid" href={data.applyUrl} target="_blank" rel="noopener noreferrer"><span>Apply</span><span aria-hidden="true">↗</span></a>
      </section>}
    </div>
  );
}

const jobsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/jobs',
  component: JobsScreen,
});
const jobDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/jobs/$slug',
  component: JobDetailScreen,
});

export const routeTree = rootRoute.addChildren([overviewRoute, feedbackRoute, feedbackRequestRoute, feedbackHistoryRoute, hostNotesRoute, memberGoalsRoute, jobsRoute, jobDetailRoute]);
