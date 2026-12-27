/**
 * Single source of truth for Instagram Web DOM selectors.
 *
 * Strict invariants:
 * - NO obfuscated/generated CSS class names.
 * - NO English-only visible text matching (must stay locale-independent).
 * - NO hooks into <video> playback prototypes or media controls.
 */
export const SELECTORS = {
  /** Fixed navigation links to Reels and Explore. */
  navReelsLinks: 'a[href="/reels/"], a[href^="/reels/"]',
  navExploreLinks: 'a[href="/explore/"], a[href^="/explore/"]',
  /** Profile tablist Reels tab. */
  profileReelsTab: '[role="tablist"] a[href$="/reels/"]',
  /** Feed post card container. */
  article: 'article',
  /** Reel media link inside feed cards or DM threads. */
  reelLink: 'a[href^="/reel/"], a[href*="/reel/"]',
  /** Explore grid media links (auto-loaded posts/Reels). */
  exploreMediaLinks: 'a[href^="/p/"], a[href^="/reel/"], a[href*="/reel/"]',
  /** Story tray region on the home feed (stable data-pagelet anchor). */
  storiesTray: '[data-pagelet="story_tray"]',
  /** Home / logo links (hidden in Messages-only mode). */
  homeLinks: 'a[href="/"]',
  /** Main feed container (used in Messages-only mode). */
  main: 'main',
} as const;

export const ATTR = {
  disabled: 'data-ff-disabled',
  mode: 'data-ff-mode',
  route: 'data-ff-route',
  hideReels: 'data-ff-hide-reels',
  hideDmReels: 'data-ff-hide-dm-reels',
  hideExplore: 'data-ff-hide-explore',
  hideSuggestedAccounts: 'data-ff-hide-suggested-accounts',
  hideExploreSearchOnly: 'data-ff-hide-explore-search',
  hideProfileFlagged: 'data-ff-hide-profile-flagged',
  hideSuggested: 'data-ff-hide-suggested',
  hideSponsored: 'data-ff-hide-sponsored',
  hideStories: 'data-ff-hide-stories',
  hidden: 'data-ff-hidden',
  reason: 'data-ff-reason',
  dmReelMasked: 'data-ff-dm-reel-masked',
} as const;

export type RouteKind = 'home' | 'direct' | 'reels' | 'explore' | 'profile' | 'other';

const RESERVED_PROFILE_SEGMENTS = new Set([
  'explore',
  'reels',
  'reel',
  'direct',
  'stories',
  'accounts',
  'p',
  'tv',
  'developer',
  'legal',
  'about',
  'help',
  'api',
  'web',
  'search',
  'emails',
  'session',
  'oauth',
  'graphql',
  'challenge',
  'your_activity',
  'settings',
]);

export function isDirectMessagesPath(pathname: string): boolean {
  return pathname === '/direct' || pathname.startsWith('/direct/');
}

export function isReelsPath(pathname: string): boolean {
  return pathname === '/reels' || pathname.startsWith('/reels/') || pathname.startsWith('/reel/');
}

export function isExplorePath(pathname: string): boolean {
  return pathname === '/explore' || pathname.startsWith('/explore/');
}

/** True for the dedicated "Suggested people" page under Explore. */
export function isExplorePeoplePath(pathname: string): boolean {
  return pathname === '/explore/people' || pathname.startsWith('/explore/people/');
}

/** True for a profile route such as `/username/` or `/username/reels/`. */
export function isProfilePath(pathname: string): boolean {
  const match = /^\/([A-Za-z0-9._]+)(?:\/(?:reels|tagged|reposts)\/?)?\/?$/.exec(pathname);
  if (!match) return false;
  const segment = match[1]!.toLowerCase();
  return !RESERVED_PROFILE_SEGMENTS.has(segment);
}

/** True for a single-segment profile href like `/username/` (not `/p/...` or nav links). */
export function isProfileHref(href: string | null | undefined): boolean {
  if (typeof href !== 'string') return false;
  const match = /^\/([A-Za-z0-9._]+)\/?$/.exec(href);
  if (!match) return false;
  return !RESERVED_PROFILE_SEGMENTS.has(match[1]!.toLowerCase());
}

export function routeOf(pathname: string): RouteKind {
  if (pathname === '/' || pathname === '') return 'home';
  if (isDirectMessagesPath(pathname)) return 'direct';
  if (isReelsPath(pathname)) return 'reels';
  if (isExplorePath(pathname)) return 'explore';
  if (isProfilePath(pathname)) return 'profile';
  return 'other';
}
