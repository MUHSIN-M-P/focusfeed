import { describe, expect, it } from 'vitest';
import {
  ATTR,
  isDirectMessagesPath,
  isExplorePath,
  isExplorePeoplePath,
  isProfileHref,
  isProfilePath,
  isReelsPath,
  routeOf,
  SELECTORS,
} from '../../src/isolated/selectors';

describe('selectors & route helpers', () => {
  it('classifies Instagram paths accurately', () => {
    expect(isDirectMessagesPath('/direct/inbox/')).toBe(true);
    expect(isDirectMessagesPath('/direct/t/12345/')).toBe(true);
    expect(isDirectMessagesPath('/')).toBe(false);

    expect(isReelsPath('/reels/')).toBe(true);
    expect(isReelsPath('/reel/ABC123/')).toBe(true);
    expect(isReelsPath('/p/ABC123/')).toBe(false);

    expect(isExplorePath('/explore/')).toBe(true);
    expect(isExplorePath('/explore/tags/dev/')).toBe(true);
    expect(isExplorePath('/developer/')).toBe(false);

    expect(isExplorePeoplePath('/explore/people/')).toBe(true);
    expect(isExplorePeoplePath('/explore/people/suggested/')).toBe(true);
    expect(isExplorePeoplePath('/explore/search/keyword/')).toBe(false);
    expect(isExplorePeoplePath('/explore/')).toBe(false);
  });

  it('never uses obfuscated class selectors or English text matchers', () => {
    for (const selector of Object.values(SELECTORS)) {
      expect(selector).not.toMatch(/\._[a-z0-9]{4,}/i);
      expect(selector).not.toMatch(/suggested|sponsored/i);
      expect(selector).not.toMatch(/aria-label\s*=/i);
    }
  });

  it('uses stable structural anchors for the Stories tray and Home links', () => {
    expect(SELECTORS.storiesTray).toContain('data-pagelet="story_tray"');
    expect(SELECTORS.homeLinks).toBe('a[href="/"]');
  });

  it('recognizes profile routes without misclassifying reserved app paths', () => {
    expect(isProfilePath('/nasa/')).toBe(true);
    expect(isProfilePath('/some.user_name')).toBe(true);
    expect(isProfilePath('/nasa/reels/')).toBe(true);
    expect(isProfilePath('/nasa/tagged/')).toBe(true);
    expect(isProfilePath('/p/ABC123/')).toBe(false);
    expect(isProfilePath('/reel/ABC123/')).toBe(false);
    expect(isProfilePath('/explore/')).toBe(false);
    expect(isProfilePath('/direct/inbox/')).toBe(false);
    expect(isProfilePath('/developer/')).toBe(false);
    expect(isProfilePath('/')).toBe(false);
  });

  it('accepts single-segment profile hrefs only', () => {
    expect(isProfileHref('/nasa/')).toBe(true);
    expect(isProfileHref('/nasa')).toBe(true);
    expect(isProfileHref('/p/ABC123/')).toBe(false);
    expect(isProfileHref('/reels/')).toBe(false);
    expect(isProfileHref('/explore/')).toBe(false);
    expect(isProfileHref('https://www.instagram.com/nasa/')).toBe(false);
    expect(isProfileHref(null)).toBe(false);
  });

  it('classifies route kinds and exposes the new root attributes and selector', () => {
    expect(routeOf('/')).toBe('home');
    expect(routeOf('/direct/inbox/')).toBe('direct');
    expect(routeOf('/reels/')).toBe('reels');
    expect(routeOf('/explore/')).toBe('explore');
    expect(routeOf('/nasa/')).toBe('profile');
    expect(routeOf('/p/ABC123/')).toBe('other');

    expect(ATTR.route).toBe('data-ff-route');
    expect(ATTR.hideSuggestedAccounts).toBe('data-ff-hide-suggested-accounts');
    expect(ATTR.hideExploreSearchOnly).toBe('data-ff-hide-explore-search');
    expect(ATTR.hideProfileFlagged).toBe('data-ff-hide-profile-flagged');
    expect(SELECTORS.exploreMediaLinks).toContain('a[href^="/p/"]');
  });
});
