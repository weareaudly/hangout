import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {createRootRoute, createRoute, Link, Outlet, useRouterState} from '@tanstack/react-router';
import {useEffect, useState} from 'react';

import {logout} from '../platform/browser';
import type {Abilities, FeedbackSubmission, Member, Viewer} from '../lib/types';
import {api, errorMessage, read} from './api';
import {Button, Field, rules, useForm} from './ui';

const NAV = [
  {to: '/', label: 'Overview', icon: '◌', exact: true},
  {to: '/feedback', label: 'Feedback Machine', icon: '✦'},
] as const;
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

function useScreenTitle() {
  const path = useRouterState({select: state => state.location.pathname.replace(/^\/portal/, '') || '/'});
  return NAV.find(item => ('exact' in item && item.exact) ? path === item.to : path === item.to || path.startsWith(`${item.to}/`))?.label ?? 'Dashboard';
}

const rootRoute = createRootRoute({
  component: function Shell() {
    const me = useMe();
    const [menuOpen, setMenuOpen] = useState(false);
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [feedbackNavOpen, setFeedbackNavOpen] = useState(true);
    const [signingOut, setSigningOut] = useState(false);
    const viewer = me.data?.viewer;
    const feedbackPath = useRouterState({select: state => state.location.pathname.replace(/^\/portal/, '')});
    useEffect(() => {
      if (feedbackPath !== '/feedback') setFeedbackNavOpen(true);
    }, [feedbackPath]);
    return (
      <div className="portal-shell" data-menu-open={menuOpen || undefined} data-sidebar-collapsed={sidebarCollapsed || undefined}>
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
          </nav>
          <button className="portal-collapse-button" type="button" aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed(collapsed => !collapsed)}>{sidebarCollapsed ? '›' : '‹'}</button>
          <div className="portal-sidebar-foot" aria-hidden="true" />
        </aside>
        {menuOpen && <button className="portal-menu-backdrop" type="button" aria-label="Close sidebar" onClick={() => setMenuOpen(false)} />}
        <div className="portal-main">
          <header className="portal-topbar">
            <button className="portal-menu-button" type="button" aria-label="Open dashboard menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}>☰</button>
            <p className="portal-title">{useScreenTitle()}</p>
            {viewer && <div className="portal-viewer"><Avatar viewer={viewer}/><span className="portal-viewer-name">{viewer.name}</span>{viewer.preview ? <span className="portal-chip">Preview</span> : <Button variant="link" size="sm" pending={signingOut} pendingLabel="Signing out…" onClick={() => { setSigningOut(true); void logout(); }}>Sign out</Button>}</div>}
          </header>
          <main className="portal-content"><Outlet /></main>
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
      <div className="portal-page portal-home">
        {me.error && <ErrorNote error={me.error}/>}
        <section className="portal-welcome">
          <h2>{viewer ? <>Welcome back, <span className="portal-welcome-name">{firstName}</span></> : 'Welcome back'}</h2>
        </section>
        <section className="portal-host-message" aria-label="Host message">
          <div className="portal-host-message-slot">
            <div className="portal-host-message-content"><img className="portal-host-message-avatar" src="https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=240&h=192&q=80" alt="" width="72" height="62" /><div><p className="portal-host-message-name">Tino Joe Huruba</p><p className="portal-host-message-copy">Hey {firstName}, you’re making good progress. Keep building and share your next step when you’re ready.</p></div></div>
            <a className="event-link portal-host-message-cta" href="/ecosystem#sessions"><span>RESPOND</span><span aria-hidden="true">↗</span></a>
          </div>
        </section>
        <section className="portal-section-heading"><div><h3>Your community, at a glance</h3></div><span className="portal-section-rule" aria-hidden="true"/></section>
        <div className="portal-card-grid">
          <Link className="portal-feature-card portal-feature-card-orange" to="/feedback"><span className="portal-card-number">01</span><span className="portal-card-arrow" aria-hidden="true">↗</span><h3>Feedback Machine</h3><p>Send work to an admin for considered feedback.</p></Link>
          <a className="portal-feature-card portal-feature-card-ink" href="/feeds"><span className="portal-card-number">02</span><span className="portal-card-arrow" aria-hidden="true">↗</span><h3>Open the community</h3><p>See the latest conversations and activity.</p></a>
        </div>
      </div>
    );
  },
});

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
        <div className="portal-page-heading"><div><p className="portal-eyebrow">Workspace / 02</p><h2>Feedback Machine</h2><p>Send in work and give a reviewer the context they need to give useful feedback.</p></div><span className="portal-page-number">03</span></div>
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

export const routeTree = rootRoute.addChildren([overviewRoute, feedbackRoute, feedbackRequestRoute, feedbackHistoryRoute]);
