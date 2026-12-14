/**
 * The site's own words: navigation, home and about copy.
 *
 * Edit freely. The community's NAME and LOGO are not here: they come from the
 * platform (`GET /site-api/site`), so a rename in the community dashboard shows up here
 * without a Publish. Use `{name}` in any string below for the community name.
 */

export interface NavItem {
  label: string;
  href: string;
}

/**
 * Site navigation. Every href is either a page of THIS site (`/`, `/blog`,
 * `/about`, `/portal`) or an App page (`/feeds`, `/login`…) —
 * all plain links. Never point one at a path that is neither.
 */
export const NAV: NavItem[] = [
  {label: 'Home', href: '/'},
  {label: 'Hosts', href: '/hosts'},
  {label: 'Courses', href: '/courses'},
  {label: 'Ecosystem', href: '/ecosystem'},
  {label: 'Blog', href: '/blog'},
  {label: 'About', href: '/about'},
];

export const HEADER_NAV: NavItem[] = [
  {label: 'Courses', href: '/courses'},
  {label: 'Hangouts', href: '/ecosystem#sessions'},
  {label: 'Meet Your Hosts', href: '/hosts'},
  {label: 'About', href: '/about'},
];

/** The home page, top to bottom. Each block is one section; reorder or drop freely. */
export const HOME = {
  hero: {
    eyebrow: 'An academy for the creatively curious',
    title: 'The next chapter starts with access.',
    body: 'Hangout brings you closer to the people, practice and perspective that move creative work forward.',
  },
  features: {
    title: '“It’s a school that doesn’t have to feel like school.”',
    items: [
      {
        title: 'Access active industry professionals',
        body: 'Learn from active practitioners. Gain access to professional knowledge, experience, insights and perspectives that extend beyond conventional instruction.',
      },
      {
        title: 'Learning by doing',
        body: 'Develop through structured courses, practical challenges, project feedback, workshops and shared creative experiences.',
      },
      {
        title: 'Grow through community',
        body: 'Connect with people who share your interests, exchange ideas, collaborate and develop alongside others in your discipline.',
      },
    ],
  },
  quote: {
    text: 'Hangout gave me a way into conversations I thought were closed to me. I left with better work and more confidence to show it.',
    author: 'Maya, emerging creative · placeholder testimonial',
  },
  cta: {
    title: "Your next chapter doesn't have to happen alone.",
    body: 'Connect with experience, gain access to the people around it and keep growing with a community that meets you where you are.',
  },
};

export const ABOUT = {
  title: 'A place to make your way in.',
  lede: 'Hangout is a modern academy built around people, expertise and community-led growth.',
  sections: [
    {
      heading: 'Access is the starting point',
      body: 'The creative world can feel full of invisible doors. Hangout exists to make the people, knowledge and experiences behind them more reachable.',
    },
    {
      heading: 'Practice over performance',
      body: 'We bring active practitioners, structured learning and shared experiences together so growth becomes something you can take part in, not just watch from the outside.',
    },
    {
      heading: 'Built for the long middle',
      body: 'Whether you are finding your first direction or looking for a fresh perspective, Hangout is designed to keep you moving with other people around you.',
    },
  ],
};

/** Fill `{name}` with the community's name. */
export function withName(text: string, name: string): string {
  return text.replaceAll('{name}', name);
}

/**
 * Coming-soon switch. While `true`, the LIVE site shows only a "coming soon"
 * page (every page, the portal and `/site-api`), so visitors can't see the
 * unfinished site. The editor Preview is never affected: keep building there.
 * At launch: set to `false`, delete `public/_headers`, then Publish.
 */
export const COMING_SOON = true;
