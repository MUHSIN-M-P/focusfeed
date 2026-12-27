import type { StateSnapshot } from '../shared/messages';
import { snapshotFromRawStore } from '../shared/snapshot';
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
} from './selectors';

let currentState: StateSnapshot | null = null;
let observer: MutationObserver | null = null;
let scheduled = false;
let lastReportedHidden = 0;

function setBoolAttr(el: HTMLElement, name: string, value: boolean): void {
  if (value) {
    el.setAttribute(name, 'true');
  } else {
    el.removeAttribute(name);
  }
}

export function applyRootAttributes(state: StateSnapshot): void {
  const root = document.documentElement;
  if (!root) return;

  const { store, effectiveProfile } = state;
  setBoolAttr(root, ATTR.disabled, store.killSwitch);
  root.setAttribute(ATTR.mode, effectiveProfile.modePreset);
  root.setAttribute(ATTR.route, routeOf(window.location.pathname));
  setBoolAttr(root, ATTR.hideReels, effectiveProfile.hide.reels);
  setBoolAttr(root, ATTR.hideDmReels, effectiveProfile.hide.dmReels);
  setBoolAttr(root, ATTR.hideExplore, effectiveProfile.hide.explore);
  setBoolAttr(root, ATTR.hideSuggestedAccounts, effectiveProfile.hide.suggestedAccounts);
  setBoolAttr(root, ATTR.hideExploreSearchOnly, effectiveProfile.hide.exploreSearchOnly);
  setBoolAttr(root, ATTR.hideProfileFlagged, effectiveProfile.hide.profileFlagged);
  setBoolAttr(root, ATTR.hideSuggested, effectiveProfile.hide.suggested);
  setBoolAttr(root, ATTR.hideSponsored, effectiveProfile.hide.sponsored);
  setBoolAttr(root, ATTR.hideStories, effectiveProfile.hide.stories);
}

function clearAppliedTags(doc: Document = document): void {
  doc.querySelectorAll(`[${ATTR.hidden}]`).forEach((el) => {
    el.removeAttribute(ATTR.hidden);
    el.removeAttribute(ATTR.reason);
  });
  doc.querySelectorAll(`[${ATTR.dmReelMasked}]`).forEach((el) => {
    el.removeAttribute(ATTR.dmReelMasked);
  });
}

/** Whether a previously applied DOM tag is still justified by the active state. */
export function isHiddenReasonActive(
  reason: string | null,
  state: StateSnapshot,
  path: string,
): boolean {
  if (state.store.killSwitch) return false;
  const { hide, modePreset } = state.effectiveProfile;
  switch (reason) {
    case 'messages_only':
      return modePreset === 'messages_only' && !isDirectMessagesPath(path);
    case 'reel_in_feed':
      return hide.reels && !isDirectMessagesPath(path) && !path.startsWith('/p/');
    case 'stories_tray':
      return hide.stories;
    case 'suggested_accounts':
      return (
        hide.suggestedAccounts && (!isExplorePath(path) || isExplorePeoplePath(path))
      );
    case 'profile_flagged_reel':
      return hide.profileFlagged && hide.reels && isProfilePath(path);
    default:
      return true;
  }
}

/**
 * Restore DOM nodes whose hide flag was turned off (or whose route changed)
 * without waiting for a full page reload. Still-active tags stay untouched so
 * their hidden counter is not incremented again.
 */
export function pruneInactiveHiddenTags(
  doc: Document,
  state: StateSnapshot,
  path: string,
): number {
  let restored = 0;
  if (state.store.killSwitch) {
    const hiddenCount = doc.querySelectorAll(`[${ATTR.hidden}]`).length;
    clearAppliedTags(doc);
    return hiddenCount;
  }

  doc.querySelectorAll(`[${ATTR.hidden}="true"]`).forEach((el) => {
    const reason = el.getAttribute(ATTR.reason);
    if (!isHiddenReasonActive(reason, state, path)) {
      el.removeAttribute(ATTR.hidden);
      el.removeAttribute(ATTR.reason);
      restored += 1;
    }
  });

  const shouldMaskDmReels =
    state.effectiveProfile.hide.dmReels && isDirectMessagesPath(path);
  if (!shouldMaskDmReels) {
    doc.querySelectorAll(`[${ATTR.dmReelMasked}]`).forEach((el) => {
      el.removeAttribute(ATTR.dmReelMasked);
    });
  }
  return restored;
}

function hideElement(el: Element, reason: string): boolean {
  if (el.getAttribute(ATTR.hidden) === 'true') return false;
  el.setAttribute(ATTR.hidden, 'true');
  el.setAttribute(ATTR.reason, reason);
  return true;
}

/**
 * Pure route-redirect decision. Explore search-only wins over the Explore
 * redirect so a direct /explore search (or people search) URL stays usable
 * while the nav link and auto-loaded grid remain hidden.
 */
export function routeRedirectTarget(state: StateSnapshot, path: string): string | null {
  if (state.store.killSwitch) return null;
  const { hide, modePreset } = state.effectiveProfile;

  if (modePreset === 'messages_only' && (path === '/' || isReelsPath(path) || isExplorePath(path))) {
    return isDirectMessagesPath(path) ? null : '/direct/inbox/';
  }

  if (hide.reels && (path === '/reels' || path.startsWith('/reels/'))) {
    return '/';
  }

  if (hide.explore && !hide.exploreSearchOnly && isExplorePath(path)) {
    return '/';
  }

  return null;
}

function maybeRedirectBlockedRoute(state: StateSnapshot): void {
  const target = routeRedirectTarget(state, window.location.pathname);
  if (target) {
    window.location.replace(target);
  }
}

const SUGGESTED_ACCOUNTS_REASON = 'suggested_accounts';
const INTERACTIVE_CONTROL_SELECTOR = 'button, [role="button"]';
const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6';

function hasProfileLink(el: Element): boolean {
  return Array.from(el.querySelectorAll('a[href]')).some((link) =>
    isProfileHref(link.getAttribute('href')),
  );
}

function containsPostLink(el: Element): boolean {
  return Array.from(el.querySelectorAll('a[href]')).some((link) => {
    const href = link.getAttribute('href') ?? '';
    return href.startsWith('/p/') || href.startsWith('/reel/') || href.includes('/reel/');
  });
}

function hasInteractiveControl(el: Element): boolean {
  return (
    el.matches(INTERACTIVE_CONTROL_SELECTOR) ||
    el.querySelector(INTERACTIVE_CONTROL_SELECTOR) !== null
  );
}

/** Structural suggested-account card/row: profile link + follow/card control, never media posts. */
export function isSuggestedAccountCard(el: Element): boolean {
  if (!hasProfileLink(el)) return false;
  if (containsPostLink(el)) return false;
  return hasInteractiveControl(el);
}

function suggestedListItems(ul: Element): Element[] {
  // Live carousels include empty spacer <li> items, so ignore empty ones.
  return Array.from(ul.children).filter(
    (child) => child.tagName === 'LI' && child.children.length > 0,
  );
}

function headingContainerFor(el: Element, doc: Document): Element {
  let container: Element = el;
  // Prefer an ancestor that owns a section heading so the title and any
  // "See all" control disappear with the account list.
  if (el.querySelector(HEADING_SELECTOR)) return container;
  let cursor: Element | null = el;
  for (let depth = 0; depth < 10 && cursor && cursor !== doc.body; depth += 1) {
    cursor = cursor.parentElement;
    if (cursor && cursor.querySelector(HEADING_SELECTOR)) {
      container = cursor;
      break;
    }
  }
  return container;
}

function hideSuggestedAccountsList(ul: Element, doc: Document): boolean {
  const inArticle = ul.closest(SELECTORS.article);
  if (inArticle) {
    return hideElement(inArticle, SUGGESTED_ACCOUNTS_REASON);
  }
  return hideElement(headingContainerFor(ul, doc), SUGGESTED_ACCOUNTS_REASON);
}

/** Hide the /explore/people/ suggested-account rows (native Follow buttons, no ul). */
export function hideExplorePeopleSuggestions(doc: Document): number {
  const root = doc.querySelector('main') ?? doc;
  const rows = new Set<Element>();

  root.querySelectorAll('a[href]').forEach((link) => {
    if (!isProfileHref(link.getAttribute('href'))) return;
    let cursor: Element | null = link.parentElement;
    for (let depth = 0; depth < 10 && cursor && cursor !== doc.body; depth += 1) {
      if (cursor.matches(SELECTORS.article) || containsPostLink(cursor)) break;
      if (cursor.querySelector(INTERACTIVE_CONTROL_SELECTOR)) {
        rows.add(cursor);
        break;
      }
      cursor = cursor.parentElement;
    }
  });

  if (rows.size === 0) return 0;

  // Count candidate rows under each ancestor so we can find the list container.
  const counts = new Map<Element, number>();
  rows.forEach((row) => {
    let parent = row.parentElement;
    for (let depth = 0; depth < 6 && parent && parent !== doc.body; depth += 1) {
      counts.set(parent, (counts.get(parent) ?? 0) + 1);
      parent = parent.parentElement;
    }
  });

  let hidden = 0;
  const processed = new Set<Element>();
  rows.forEach((row) => {
    if (row.closest(`[${ATTR.hidden}="true"]`)) return;

    let group: Element | null = null;
    let parent = row.parentElement;
    for (let depth = 0; depth < 6 && parent && parent !== doc.body; depth += 1) {
      if ((counts.get(parent) ?? 0) >= 2) {
        group = parent;
        break;
      }
      parent = parent.parentElement;
    }

    if (!group) {
      if (hideElement(row, SUGGESTED_ACCOUNTS_REASON)) hidden += 1;
      return;
    }
    if (processed.has(group)) return;
    processed.add(group);
    if (hideElement(headingContainerFor(group, doc), SUGGESTED_ACCOUNTS_REASON)) hidden += 1;
  });

  return hidden;
}

/**
 * Hide "Suggested for you" account cards/lists structurally (no English text
 * matching): card lists on home/profile/sidebar plus the Explore people page.
 * Explore search results stay untouched.
 */
export function hideSuggestedAccountsDom(doc: Document, path: string): number {
  let hidden = 0;

  if (isExplorePeoplePath(path)) {
    return hideExplorePeopleSuggestions(doc);
  }
  if (isExplorePath(path)) return 0;

  doc.querySelectorAll('ul').forEach((ul) => {
    if (ul.closest(`[${ATTR.hidden}="true"]`)) return;
    const items = suggestedListItems(ul);
    if (items.length === 0) return;
    const matched = items.filter(isSuggestedAccountCard);
    if (matched.length === 0) return;

    // Tolerate a stray non-card item in a suggestion rail, but never hide a
    // mixed list wholesale when only a minority look like account cards.
    if (matched.length >= 2 && matched.length * 2 >= items.length) {
      if (hideSuggestedAccountsList(ul, doc)) hidden += 1;
      return;
    }
    for (const item of matched) {
      if (hideElement(item, SUGGESTED_ACCOUNTS_REASON)) hidden += 1;
    }
  });

  return hidden;
}

function scanDom(): void {
  scheduled = false;
  if (!currentState || currentState.store.killSwitch) return;

  const root = document.documentElement;
  if (root) root.setAttribute(ATTR.route, routeOf(window.location.pathname));

  const { hide, modePreset } = currentState.effectiveProfile;
  const path = window.location.pathname;
  pruneInactiveHiddenTags(document, currentState, path);
  let newlyHidden = 0;

  // Messages-only mode: hide feed articles if user lands on home momentarily.
  if (modePreset === 'messages_only' && !isDirectMessagesPath(path)) {
    document.querySelectorAll(SELECTORS.article).forEach((article) => {
      if (hideElement(article, 'messages_only')) newlyHidden += 1;
    });
  }

  // Mask shared Reel previews inside DMs without breaking message text or inputs.
  if (hide.dmReels && isDirectMessagesPath(path)) {
    document.querySelectorAll(SELECTORS.reelLink).forEach((link) => {
      if (link.getAttribute(ATTR.dmReelMasked) !== 'true') {
        link.setAttribute(ATTR.dmReelMasked, 'true');
        newlyHidden += 1;
      }
    });
  }

  // Hide inline Reel cards in feed while avoiding single-post /p/ or /direct/ views.
  if (hide.reels && !isDirectMessagesPath(path) && !path.startsWith('/p/')) {
    document.querySelectorAll(SELECTORS.article).forEach((article) => {
      const hasReelLink = article.querySelector('a[href^="/reel/"]');
      if (hasReelLink && hideElement(article, 'reel_in_feed')) {
        newlyHidden += 1;
      }
    });
  }

  // Hide stories tray when requested (structural only — avoids English label checks).
  if (hide.stories) {
    document.querySelectorAll(SELECTORS.storiesTray).forEach((tray) => {
      if (tray.closest('article')) return;
      if (hideElement(tray, 'stories_tray')) newlyHidden += 1;
    });
  }

  // Hide "Suggested for you" account cards site-wide.
  if (hide.suggestedAccounts) {
    newlyHidden += hideSuggestedAccountsDom(document, path);
  }

  // Mask DOM leftovers of flagged profile content (JSON filter handles the rest).
  if (hide.profileFlagged && isProfilePath(path)) {
    if (hide.reels) {
      document.querySelectorAll('main a[href*="/reel/"]').forEach((link) => {
        if (hideElement(link, 'profile_flagged_reel')) newlyHidden += 1;
      });
    }
  }

  // Throttle local hidden counter increments to avoid chatty runtime messages.
  lastReportedHidden += newlyHidden;
  if (lastReportedHidden > 0) {
    const batch = lastReportedHidden;
    lastReportedHidden = 0;
    void browser.runtime
      .sendMessage({ type: 'FF_INCREMENT_HIDDEN', count: batch })
      .catch(() => undefined);
  }
}

function scheduleScan(): void {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(scanDom);
}

function applyState(state: StateSnapshot): void {
  currentState = state;
  applyRootAttributes(state);

  if (state.store.killSwitch) {
    clearAppliedTags();
    return;
  }

  // Restore nodes hidden by flags that were just turned off; still-enabled
  // filters keep their tags so they do not flicker or recount.
  pruneInactiveHiddenTags(document, state, window.location.pathname);
  maybeRedirectBlockedRoute(state);
  scheduleScan();
}

async function fetchAndApplyState(): Promise<void> {
  try {
    const response = (await browser.runtime.sendMessage({
      type: 'FF_GET_STATE',
    })) as { ok: true; state: StateSnapshot } | { ok: false; error: string } | undefined;
    if (response && response.ok) {
      applyState(response.state);
    }
  } catch {
    // Fail open: never break Instagram if background SW is restarting.
  }
}

function startObserver(): void {
  if (observer || !document.documentElement) return;
  observer = new MutationObserver(() => {
    scheduleScan();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}

export function initDomFallback(): void {
  // Listen for live rule updates pushed by the single-writer background SW.
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (
      typeof raw === 'object' &&
      raw !== null &&
      'type' in raw &&
      (raw as { type: unknown }).type === 'FF_STATE_UPDATED' &&
      'state' in raw
    ) {
      applyState((raw as { state: StateSnapshot }).state);
    }
  });

  // Fallback: apply storage changes directly so toggles always restore/show
  // DOM content immediately, even if the tab broadcast is missed.
  browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !('focusfeedStore' in changes)) return;
    const direct = snapshotFromRawStore(changes.focusfeedStore.newValue);
    if (direct) {
      applyState(direct);
    } else {
      void fetchAndApplyState();
    }
  });

  // Re-sync rules after Back/Forward cache (bfcache) restoration.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      void fetchAndApplyState();
    }
  });
  window.addEventListener('popstate', scheduleScan);

  void fetchAndApplyState();
  startObserver();
}
