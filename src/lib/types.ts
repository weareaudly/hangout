/**
 * The shapes the Site API answers with. Browser-safe (no server code): pages,
 * the portal and `src/server/` all import them from here.
 *
 * Every one is OUR shape, built field by field from the platform's answers, so
 * nothing the platform adds later (a member's email, say) reaches a page.
 */

export type {Site, Viewer, ViewerState} from '../platform/types';

export interface PostAuthor {
  id: number;
  /** Already joined. Never an email. */
  name: string;
  avatar: string | null;
}

export interface PostTerm {
  id: number;
  name: string;
  slug: string;
}

export interface PostSummary {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  coverUrl: string | null;
  publishedAt: string | null;
  authors: PostAuthor[];
  categories: PostTerm[];
  tags: PostTerm[];
}

export interface Post extends PostSummary {
  /** Rich-text HTML from the community's blog editor, already sanitized. */
  content: string;
}

export interface PostsPage {
  posts: PostSummary[];
  page: number;
  hasMore: boolean;
}

export type JobType = 'full-time' | 'part-time' | 'contract' | 'internship';
export const JOB_TYPES: JobType[] = ['full-time', 'part-time', 'contract', 'internship'];

export interface JobSummary {
  id: number;
  slug: string;
  title: string;
  company: string;
  location: string;
  type: string;
  remote: boolean;
  status: string;
  createdAt: string;
}

export interface Job extends JobSummary {
  description: string;
  applyUrl: string;
}

export interface JobsPage {
  jobs: JobSummary[];
  /** Pass back as `?before=` for the next page; null on the last one. */
  nextBefore: number | null;
}

/** What the visitor may do on THIS site (derived from their Role Manager codenames). */
export interface Abilities {
  manageJobs: boolean;
  /** Write and remove host notes (`community:site:update`). */
  manageHostNotes: boolean;
  manageGoals: boolean;
}

export interface Member {
  id: number;
  slug: string;
  name: string;
  avatar: string | null;
  role: string | null;
}

export interface Channel {
  id: number;
  name: string;
  slug: string;
  type: string;
  emoji: string | null;
  icon: string | null;
}

export interface UploadRow {
  id: number;
  url: string;
  originalName: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
}

export interface FeedbackSubmission {
  id: number;
  hostProfileIds: number[];
  title: string;
  workUrl: string;
  brief: string;
  packageKey: string;
  paymentStatus: string;
  reviewStatus: string;
  createdAt: string;
  updatedAt: string;
}

/** A milestone's state: to do, marked done by the member (awaiting a host), or confirmed by a host. */
export type MilestoneStatus = 'todo' | 'claimed' | 'done';

/** One small, actionable step towards a goal. */
export interface GoalMilestone {
  id: number;
  position: number;
  title: string;
  status: MilestoneStatus;
  /** The host who confirmed it (display name only), when `done`. */
  confirmedByName: string | null;
}

/**
 * How a goal is doing against its agreed deadline: `done` (every milestone
 * confirmed), `behind` (confirmed progress lags the share of time used, or the
 * date has passed), `on_track`, or `no_date` (agreed before deadlines existed).
 */
export type GoalPace = 'done' | 'on_track' | 'behind' | 'no_date';

/** One of a member's goals (`/site-api/goals`), agreed with a host. */
export interface MemberGoal {
  position: number;
  title: string;
  /** The agreed deadline, `YYYY-MM-DD`, or null for goals set before deadlines. */
  dueDate: string | null;
  /** Whole days from today (UTC) to the deadline; negative once it has passed. */
  daysLeft: number | null;
  pace: GoalPace;
  /** When the goal was agreed (ISO): the start of its time window. */
  agreedAt: string;
  /** 0–100: the share of its milestones a host has confirmed (0 with no milestones). */
  progress: number;
  /** The host who last set the goals (display name only). */
  agreedByName: string | null;
  milestones: GoalMilestone[];
  updatedAt: string;
}

/** One slide of the dashboard's spotlight (`GET /site-api/showcase`). */
export interface ShowcaseItem {
  kind: 'event' | 'course';
  id: string;
  title: string;
  description: string | null;
  image: string | null;
  /** A community App page (`/events/<slug>`, `/courses/<slug>`): link with a plain `<a href>`. */
  href: string;
  /** Events only: the next occurrence's start (UTC). */
  startsAt: string | null;
  /** "Online", "In person", "8 lessons"… */
  detail: string | null;
}

/** A host's note to a member, or to everyone (`/site-api/host-notes`). */
export interface HostNote {
  id: number;
  authorName: string;
  authorAvatar: string | null;
  /** The host's community profile (`/profile/<slug>`), when known. */
  authorSlug: string | null;
  /** null = sent to every member. */
  recipientProfileId: number | null;
  recipientName: string | null;
  message: string;
  createdAt: string;
}
