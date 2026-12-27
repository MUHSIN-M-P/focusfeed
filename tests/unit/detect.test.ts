import { describe, expect, it } from 'vitest';
import {
  detectKind,
  detectMediaItem,
  isProfileTimelinePayload,
  isSuggestedAccountsRecord,
  looksLikeFeedPayload,
  type MediaItem,
} from '../../src/engine/detect';

describe('detectKind extractor order', () => {
  it('detects story, ad, reel, carousel, suggested, and post shapes', () => {
    // Story wins over everything else.
    expect(detectKind({ reel_type: 'story', pk: '1', is_ad: true })).toBe('story');
    // Ad wins over reel markers (sponsored Reels are ads first).
    expect(
      detectKind({ is_ad: true, product_type: 'clips', media_type: 2, video_versions: [] }),
    ).toBe('ad');
    expect(detectKind({ ad_id: '999', pk: '1', media_type: 1 })).toBe('ad');
    // Reel / clip.
    expect(detectKind({ pk: '1', product_type: 'clips', media_type: 2 })).toBe('reel');
    expect(detectKind({ pk: '1', clips_metadata: { audio_info: {} } })).toBe('reel');
    expect(detectKind({ pk: '1', media_type: 2, video_versions: [] })).toBe('reel');
    // Carousel.
    expect(detectKind({ pk: '1', media_type: 8, user: { pk: '2' } })).toBe('carousel');
    expect(detectKind({ pk: '1', carousel_media: [], user: { pk: '2' } })).toBe('carousel');
    // Suggested.
    expect(detectKind({ pk: '1', is_suggested: true, user: { pk: '2' } })).toBe('suggested');
    expect(
      detectKind({ pk: '1', follow_ranking_token: 'tok', user: { pk: '2' } }),
    ).toBe('suggested');
    expect(
      detectKind({
        pk: '1',
        media_type: 1,
        user: { pk: '2', friendship_status: { following: false } },
      }),
    ).toBe('suggested');
    // Standard post.
    expect(
      detectKind({
        pk: '1',
        media_type: 1,
        user: { pk: '2', friendship_status: { following: true } },
      }),
    ).toBe('post');
    expect(detectKind({ pk: '1', media_type: 1, owner: { pk: '2' } })).toBe('post');
    // Not media.
    expect(detectKind({ pk: '1', username: 'plain_user' })).toBeNull();
    expect(detectKind({})).toBeNull();
  });

  it('keeps reels and ads out of suggested when following is false', () => {
    expect(
      detectKind({
        pk: '1',
        product_type: 'clips',
        media_type: 2,
        user: { pk: '2', friendship_status: { following: false } },
      }),
    ).toBe('reel');
    expect(
      detectKind({
        pk: '1',
        ad_id: '9',
        media_type: 1,
        user: { pk: '2', friendship_status: { following: false } },
      }),
    ).toBe('ad');
  });

  it('treats unfollowed authors as normal posts on profile timelines', () => {
    const ownerPost = {
      pk: '1',
      code: 'PROFILE_POST',
      media_type: 1,
      user: { pk: '2', username: 'profile_owner', friendship_status: { following: false } },
    };
    expect(detectKind(ownerPost)).toBe('suggested');
    expect(detectKind(ownerPost, { inProfileTimeline: true })).toBe('post');
    // Explicit suggested markers still win, even on a profile timeline.
    expect(detectKind({ ...ownerPost, is_suggested: true }, { inProfileTimeline: true })).toBe(
      'suggested',
    );
    expect(
      detectKind({ ...ownerPost, follow_ranking_token: 'tok' }, { inProfileTimeline: true }),
    ).toBe('suggested');
  });
});

describe('feed-shape helpers', () => {
  it('recognizes "Suggested for you" account units', () => {
    expect(isSuggestedAccountsRecord({ suggested_users: { suggestion_cards: [] } })).toBe(true);
    expect(isSuggestedAccountsRecord({ suggested_users: [] })).toBe(true);
    expect(isSuggestedAccountsRecord({ suggested_users: null })).toBe(false);
    expect(isSuggestedAccountsRecord({ media: { pk: '1' } })).toBe(false);
    expect(isSuggestedAccountsRecord({})).toBe(false);
  });

  it('recognizes profile timeline payloads by data key only', () => {
    expect(
      isProfileTimelinePayload({
        data: { xdt_api__v1__feed__user_timeline_graphql_connection: { edges: [] } },
      }),
    ).toBe(true);
    expect(
      isProfileTimelinePayload({
        data: { xdt_api__v1__feed__timeline__connection: { edges: [] } },
      }),
    ).toBe(false);
    expect(isProfileTimelinePayload({ data: null })).toBe(false);
    expect(isProfileTimelinePayload(null)).toBe(false);
    expect(isProfileTimelinePayload([])).toBe(false);
  });
});

describe('detectMediaItem', () => {
  it('normalizes caption, alt text, author, audio, location, hashtags, and mentions', () => {
    const ref = { parent: [], index: 0 };
    const item = detectMediaItem(
      {
        pk: 1000000002,
        code: 'SYNTH_REEL_1',
        product_type: 'clips',
        media_type: 2,
        user: {
          pk: '20002',
          username: 'trending_reels_demo',
          friendship_status: { following: false },
        },
        caption: { text: 'WAIT for it!! #Giveaway thanks @dev_notes' },
        accessibility_caption: 'Reel showing a giveaway box',
        clips_metadata: { audio_info: { title: 'Original Audio - Demo' } },
        location: { name: 'Mumbai' },
      },
      ref,
    );

    expect(item).not.toBeNull();
    const media: MediaItem = item!;
    expect(media).toMatchObject({
      id: '1000000002',
      code: 'SYNTH_REEL_1',
      authorId: '20002',
      author: 'trending_reels_demo',
      kind: 'reel',
      caption: 'WAIT for it!! #Giveaway thanks @dev_notes',
      altText: 'Reel showing a giveaway box',
      audioTitle: 'Original Audio - Demo',
      location: 'Mumbai',
      isFollowing: false,
      ref,
      hashtags: ['giveaway'],
      mentions: ['dev_notes'],
    });
  });

  it('leaves optional fields undefined when the shape lacks them', () => {
    const item = detectMediaItem(
      {
        pk: '5',
        code: 'POST_5',
        media_type: 1,
        user: { pk: '6', username: 'quiet_user' },
      },
      null,
    );
    expect(item).toMatchObject({
      id: '5',
      code: 'POST_5',
      kind: 'post',
      hashtags: [],
      mentions: [],
      ref: null,
    });
    expect(item!.caption).toBeUndefined();
    expect(item!.altText).toBeUndefined();
    expect(item!.isFollowing).toBeUndefined();
    expect(item!.audioTitle).toBeUndefined();
  });

  it('returns null for non-media records', () => {
    expect(detectMediaItem({ pk: '1', username: 'plain_user' }, null)).toBeNull();
  });
});

describe('looksLikeFeedPayload', () => {
  it('recognizes feed-shaped payloads only', () => {
    expect(looksLikeFeedPayload({ data: {} })).toBe(true);
    expect(looksLikeFeedPayload({ feed_items: [] })).toBe(true);
    expect(looksLikeFeedPayload({ edges: [] })).toBe(true);
    expect(looksLikeFeedPayload({ xdt_api__v1__feed: {} })).toBe(true);
    expect(looksLikeFeedPayload({})).toBe(false);
    expect(looksLikeFeedPayload([])).toBe(false);
    expect(looksLikeFeedPayload(null)).toBe(false);
    expect(looksLikeFeedPayload([1])).toBe(true);
  });
});
