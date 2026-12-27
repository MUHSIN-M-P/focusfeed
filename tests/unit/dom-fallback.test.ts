import { describe, expect, it } from 'vitest';
import { parseHTML } from 'linkedom';
import {
  hideExplorePeopleSuggestions,
  hideSuggestedAccountsDom,
  isHiddenReasonActive,
  isSuggestedAccountCard,
  pruneInactiveHiddenTags,
  routeRedirectTarget,
} from '../../src/isolated/dom-fallback';
import { ATTR } from '../../src/isolated/selectors';
import type { StateSnapshot } from '../../src/shared/messages';
import { MODE_PRESET_FLAGS, type ModePreset } from '../../src/shared/schema';

function docFrom(html: string): Document {
  return parseHTML(html).document as unknown as Document;
}

function stateWith(
  preset: ModePreset,
  overrides: {
    explore?: boolean;
    exploreSearchOnly?: boolean;
    killSwitch?: boolean;
    modePreset?: ModePreset;
  } = {},
): StateSnapshot {
  const base = MODE_PRESET_FLAGS[preset];
  return {
    store: {
      schemaVersion: 1,
      activeProfileId: 'default',
      profiles: [],
      idMap: {},
      killSwitch: overrides.killSwitch ?? false,
      stats: { date: '2026-12-27', hiddenToday: 0 },
    },
    effectiveProfile: {
      id: 'default',
      name: 'Focus',
      modePreset: overrides.modePreset ?? preset,
      hide: {
        ...base.hide,
        explore: overrides.explore ?? base.hide.explore,
        exploreSearchOnly: overrides.exploreSearchOnly ?? base.hide.exploreSearchOnly,
      },
      followingOnly: base.followingOnly,
      blockedUsers: [],
      keywords: [],
      whitelist: { enabled: false, users: [] },
    },
  } as unknown as StateSnapshot;
}

function sidebarCard(username: string): string {
  return `
    <li>
      <div role="button" tabindex="0">
        <a href="/${username}/"><img alt="" /></a>
        <div>
          <a href="/${username}/">${username}</a>
          <span>Suggested for you</span>
        </div>
        <div role="button">Follow</div>
        <div role="button" aria-label="Dismiss"></div>
      </div>
    </li>`;
}

function explorePersonRow(username: string): string {
  return `
    <div class="row">
      <div><a href="/${username}/"><img alt="" /></a></div>
      <div>
        <a href="/${username}/">${username}</a>
        <span>Suggested for you</span>
        <button type="button">Follow</button>
      </div>
    </div>`;
}

describe('DOM fallback — suggested accounts', () => {
  it('recognizes profile cards and ignores story/media cards', () => {
    const doc = docFrom(`
      <ul>
        ${sidebarCard('alice')}
        <li><div role="button"><span>Story</span></div></li>
        <li><div role="button"><a href="/bob/">bob</a></div><a href="/p/ABC/">Post</a></li>
      </ul>
    `);
    const items = Array.from(doc.querySelectorAll('li'));
    expect(isSuggestedAccountCard(items[0]!)).toBe(true);
    expect(isSuggestedAccountCard(items[1]!)).toBe(false);
    expect(isSuggestedAccountCard(items[2]!)).toBe(false);
  });

  it('hides sidebar suggested-account list + heading, tolerating spacer and stray items', () => {
    const doc = docFrom(`
      <div id="rail">
        <div id="suggest-section">
          <div><h4>Suggestions for you</h4><a href="/explore/people/">See all</a></div>
          <ul id="cards">
            <li style="width:1px"></li>
            ${sidebarCard('alice')}
            ${sidebarCard('bob')}
            ${sidebarCard('carol')}
            <li><div role="button"><span>Story</span></div></li>
          </ul>
        </div>
      </div>
    `);
    const hidden = hideSuggestedAccountsDom(doc, '/');
    expect(hidden).toBe(1);
    const section = doc.getElementById('suggest-section')!;
    expect(section.getAttribute(ATTR.hidden)).toBe('true');
    expect(section.getAttribute(ATTR.reason)).toBe('suggested_accounts');
  });

  it('hides only matching cards in a mixed list instead of the whole list', () => {
    const doc = docFrom(`
      <div id="wrap">
        <ul id="mixed">
          ${sidebarCard('alice')}
          <li><a href="/p/ABC/">Post one</a></li>
          <li><a href="/p/DEF/">Post two</a></li>
        </ul>
      </div>
    `);
    const hidden = hideSuggestedAccountsDom(doc, '/');
    expect(hidden).toBe(1);
    expect(doc.getElementById('wrap')!.hasAttribute(ATTR.hidden)).toBe(false);
    const items = Array.from(doc.querySelectorAll('#mixed > li'));
    expect(items[0]!.getAttribute(ATTR.reason)).toBe('suggested_accounts');
    expect(items[1]!.hasAttribute(ATTR.hidden)).toBe(false);
    expect(items[2]!.hasAttribute(ATTR.hidden)).toBe(false);
  });

  it('leaves stories tray and footer lists untouched', () => {
    const doc = docFrom(`
      <div data-pagelet="story_tray">
        <ul>
          <li><div role="button"><span>Story</span></div></li>
          <li><div role="button"><span>Story 2</span></div></li>
        </ul>
      </div>
      <ul id="footer">
        <li><a href="https://about.instagram.com/">About</a></li>
        <li><a href="/legal/terms/">Terms</a></li>
      </ul>
    `);
    expect(hideSuggestedAccountsDom(doc, '/')).toBe(0);
    expect(doc.querySelectorAll(`[${ATTR.hidden}]`)).toHaveLength(0);
  });

  it('hides /explore/people/ suggested rows and heading (native Follow buttons)', () => {
    const doc = docFrom(`
      <main>
        <div id="people">
          <div><h4>Suggested</h4></div>
          <div id="people-list">
            ${explorePersonRow('alice')}
            ${explorePersonRow('bob')}
            ${explorePersonRow('carol')}
          </div>
        </div>
      </main>
    `);
    const hidden = hideExplorePeopleSuggestions(doc);
    expect(hidden).toBe(1);
    const container = doc.getElementById('people')!;
    expect(container.getAttribute(ATTR.hidden)).toBe('true');
    expect(container.getAttribute(ATTR.reason)).toBe('suggested_accounts');
  });

  it('hides /explore/people/ even with a single suggested row', () => {
    const doc = docFrom(`
      <main>
        <div id="people">
          <div><h4>Suggested</h4></div>
          <div id="people-list">${explorePersonRow('alice')}</div>
        </div>
      </main>
    `);
    expect(hideExplorePeopleSuggestions(doc)).toBe(1);
    const container = doc.getElementById('people')!;
    expect(container.getAttribute(ATTR.hidden)).toBe('true');
    expect(container.getAttribute(ATTR.reason)).toBe('suggested_accounts');
  });

  it('does not touch Explore search results', () => {
    const doc = docFrom(`
      <main>
        <div id="search">
          <div id="results">${explorePersonRow('alice')}${explorePersonRow('bob')}</div>
        </div>
      </main>
    `);
    expect(hideSuggestedAccountsDom(doc, '/explore/search/keyword/')).toBe(0);
    expect(doc.querySelectorAll(`[${ATTR.hidden}]`)).toHaveLength(0);
  });

  it('keeps Explore search/people reachable when Explore search-only is on', () => {
    const state = stateWith('focus_feed');
    expect(routeRedirectTarget(state, '/explore/')).toBeNull();
    expect(routeRedirectTarget(state, '/explore/search/keyword/')).toBeNull();
    expect(routeRedirectTarget(state, '/explore/people/')).toBeNull();
    expect(routeRedirectTarget(state, '/reels/')).toBe('/');
    expect(routeRedirectTarget(stateWith('focus_feed', { killSwitch: true }), '/explore/')).toBeNull();
  });

  it('redirects Explore when search-only is off, and in messages-only mode', () => {
    expect(routeRedirectTarget(stateWith('following_stories'), '/explore/')).toBe('/');
    expect(routeRedirectTarget(stateWith('smart_filter', { explore: true }), '/explore/people/')).toBe('/');
    expect(routeRedirectTarget(stateWith('messages_only'), '/explore/people/')).toBe('/direct/inbox/');
  });

  it('does not touch feed posts or non-profile footer links', () => {
    const doc = docFrom(`
      <main>
        <article>
          <header><a href="/alice/">alice</a><button>Follow</button></header>
          <a href="/p/POST1/">Photo</a>
          <button>Like</button>
        </article>
        <div id="foot"><a href="https://about.instagram.com/">About</a><button>Help</button></div>
      </main>
    `);
    expect(hideSuggestedAccountsDom(doc, '/')).toBe(0);
    expect(doc.querySelectorAll(`[${ATTR.hidden}]`)).toHaveLength(0);
  });

  it('restores hidden nodes immediately when their flag is turned off', () => {
    const doc = docFrom(`
      <div id="suggestion" data-ff-hidden="true" data-ff-reason="suggested_accounts"></div>
      <div id="tray" data-ff-hidden="true" data-ff-reason="stories_tray"></div>
      <a id="dm" data-ff-dm-reel-masked="true"></a>
    `);
    const state = stateWith('focus_feed');
    state.effectiveProfile.hide.suggestedAccounts = false;
    state.effectiveProfile.hide.stories = true;
    const restored = pruneInactiveHiddenTags(doc, state, '/');
    expect(restored).toBe(1);

    const suggestion = doc.getElementById('suggestion')!;
    expect(suggestion.hasAttribute(ATTR.hidden)).toBe(false);
    expect(suggestion.hasAttribute(ATTR.reason)).toBe(false);
    const tray = doc.getElementById('tray')!;
    expect(tray.getAttribute(ATTR.hidden)).toBe('true');
    expect(doc.getElementById('dm')!.hasAttribute(ATTR.dmReelMasked)).toBe(false);
  });

  it('keeps route- and flag-specific tags and clears everything on kill switch', () => {
    expect(
      isHiddenReasonActive('profile_flagged_reel', stateWith('focus_feed'), '/alice/'),
    ).toBe(true);
    expect(isHiddenReasonActive('profile_flagged_reel', stateWith('focus_feed'), '/')).toBe(false);
    expect(
      isHiddenReasonActive(
        'messages_only',
        stateWith('focus_feed', { modePreset: 'messages_only' }),
        '/',
      ),
    ).toBe(true);
    expect(
      isHiddenReasonActive(
        'messages_only',
        stateWith('focus_feed', { modePreset: 'messages_only' }),
        '/direct/inbox/',
      ),
    ).toBe(false);
    expect(isHiddenReasonActive('suggested_accounts', stateWith('focus_feed'), '/explore/')).toBe(
      false,
    );
    expect(
      isHiddenReasonActive('suggested_accounts', stateWith('focus_feed'), '/explore/people/'),
    ).toBe(true);

    const doc = docFrom(`<div id="a" data-ff-hidden="true" data-ff-reason="suggested_accounts"></div>`);
    const killed = stateWith('focus_feed', { killSwitch: true });
    expect(pruneInactiveHiddenTags(doc, killed, '/')).toBe(1);
    expect(doc.getElementById('a')!.hasAttribute(ATTR.hidden)).toBe(false);
  });
});
