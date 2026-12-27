import type { HideFlags } from '../shared/schema';
import type { IconName } from './icons';

export const HIDE_FLAG_META: {
  key: keyof HideFlags;
  title: string;
  desc: string;
  icon: IconName;
}[] = [
  {
    key: 'reels',
    title: 'Reels',
    desc: 'Nav, tabs & feed Reels',
    icon: 'reels',
  },
  {
    key: 'dmReels',
    title: 'DM Reels',
    desc: 'Blur Reels in chats',
    icon: 'message',
  },
  {
    key: 'explore',
    title: 'Explore',
    desc: 'Nav link & redirect',
    icon: 'explore',
  },
  {
    key: 'suggestedAccounts',
    title: 'Suggested people',
    desc: 'Hide suggested people',
    icon: 'userMinus',
  },
  {
    key: 'exploreSearchOnly',
    title: 'Explore search',
    desc: 'Keep search, hide grid',
    icon: 'search',
  },
  {
    key: 'profileFlagged',
    title: 'Profile flags',
    desc: 'Hide flagged posts',
    icon: 'flag',
  },
  {
    key: 'suggested',
    title: 'Suggested posts',
    desc: 'Suggested feed posts',
    icon: 'sparkles',
  },
  {
    key: 'sponsored',
    title: 'Sponsored / ads',
    desc: 'Hide ads pre-render',
    icon: 'megaphone',
  },
  {
    key: 'stories',
    title: 'Stories tray',
    desc: 'Hide home Stories bar',
    icon: 'stories',
  },
];

export const PRESET_ORDER = [
  'messages_only',
  'following_stories',
  'focus_feed',
  'smart_filter',
] as const;
