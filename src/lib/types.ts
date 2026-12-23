export type Profile = {
  id: string;
  username: string;
  birth_year: number;
  city: string | null;
  bio: string | null;
  languages: string[];
  interests: string[];
  open_to_calls: boolean;
  /** Nooks Plus member (shown as the yellow "+" on their photo). */
  is_plus?: boolean;
  avatar_path: string | null;
  cover_path: string | null;
  gender: import('./gender').Gender | null;
  who_can_call: import('./gender').WhoCanCall;
  /** Show a Chat button on my card in People. */
  allow_card_chats?: boolean;
  /** Private: strangers only see nickname, photo and gender. */
  is_private?: boolean;
  /** Show my age (from birth year) on my profile. */
  show_age?: boolean;
  /** "Talk to me about": a short line shown big on their People card. */
  talk_about?: string | null;
  /** Up to 5 hashtags (without the #), shown under "Interests" on their People card. */
  hashtags?: string[];
  /** How many times they've changed their gender since sign-up (only 1 allowed). */
  gender_changes?: number;
  /** ISO country code shown as a flag; null means "Nooks" (not shown). */
  country?: string | null;
  /** When they last had the app open (null if hidden, e.g. incognito). */
  last_seen_at?: string | null;
  /** When they switched on "Open to calls" (null when it's off). */
  open_since?: string | null;
  /** Age, when the viewer is allowed to see it (people list and profile pages only). */
  age?: number | null;
  /** Nooks Plus incognito: hidden from People and profile visits aren't recorded. */
  incognito?: boolean;
  /** Suspended by a moderator. */
  banned?: boolean;
  created_at: string;
};

export type FeedTopic = {
  id: string;
  body: string;
  tags: string[];
  created_at: string;
  user_id: string;
  username: string;
  avatar_path: string | null;
  city: string | null;
  languages: string[];
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
  last_comment_username: string | null;
  last_comment_body: string | null;
  /** Card colour style ('plain' by default) and optional mood emoji. */
  style?: string;
  mood?: string | null;
  /** Whether the author lets people send notes about this topic. */
  allow_notes?: boolean;
  /** The author is open to calls and would accept a call from me: green dot on their avatar. */
  open_to_calls?: boolean;
  /** The author is a Nooks Plus member. */
  is_plus?: boolean;
};

export type TopicComment = {
  id: string;
  topic_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author: { username: string; avatar_path: string | null } | null;
};

export type CallRequest = {
  id: string;
  from_id: string;
  to_id: string;
  note: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  created_at: string;
  expires_at: string;
  from_profile: { username: string; avatar_path: string | null } | null;
  to_profile: { username: string; avatar_path: string | null } | null;
};

export type Call = {
  id: string;
  caller_id: string;
  callee_id: string;
  channel: string;
  status: 'ringing' | 'accepted' | 'declined' | 'missed' | 'ended';
  created_at: string;
  accepted_at: string | null;
  ended_at: string | null;
  /** true when an accepted call request rings the person who sent it. */
  rings_caller: boolean;
};

/** The person who has to pick up this call. */
export const answererOf = (c: Pick<Call, 'rings_caller' | 'caller_id' | 'callee_id'>) =>
  c.rings_caller ? c.caller_id : c.callee_id;
/** The person waiting for the other to pick up. */
export const dialerOf = (c: Pick<Call, 'rings_caller' | 'caller_id' | 'callee_id'>) =>
  c.rings_caller ? c.callee_id : c.caller_id;

export type Conversation = {
  id: string;
  user_a: string;
  user_b: string;
  created_by: string;
  status: 'request' | 'active' | 'ignored';
  created_at: string;
  last_message_at: string;
};

export type ConversationListItem = Conversation & {
  other: { id: string; username: string; avatar_path: string | null };
  last: Message | null;
};

export type Credits = {
  free_seconds: number;
  bonus_seconds: number;
  total_seconds: number;
  ads_today: number;
  ads_left: number;
  ad_seconds: number;
};

export type Invite = {
  code: string;
  friends_joined: number;
  friends_per_pass: number;
  pass_days: number;
  pass_until: string | null;
  passes_earned: number;
  max_passes: number;
  can_redeem: boolean;
  invited_by: string | null;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string | null;
  audio_path: string | null;
  audio_ms: number | null;
  /** A photo, stored in chat-images/<conversation id>/… (with its size, to lay it out before it loads). */
  image_path?: string | null;
  image_w?: number | null;
  image_h?: number | null;
  /** A gift given in this chat (its id in the owner's gifts, which gift, and the note with it). */
  gift_id?: string | null;
  gift?: string | null;
  gift_note?: string | null;
  created_at: string;
};

/** Where hoots stand between me and one other person. */
export type HootState = {
  can_hoot: boolean;
  total: number;
  last_from: string | null;
  last_at: string | null;
  connected: boolean;
};

/** Someone who hooted me and is waiting for a hoot back. */
export type HootForMe = {
  from_id: string;
  username: string;
  avatar_path: string | null;
  created_at: string;
  total: number;
  conversation_id: string;
};

/** An open report, as moderators see it. */
export type AdminReport = {
  id: string;
  created_at: string;
  reason: string;
  reporter: string;
  target_user_id: string | null;
  target_username: string | null;
  target_banned: boolean;
  reports_against_user: number;
  topic_id: string | null;
  topic_body: string | null;
  topic_hidden: boolean | null;
  comment_id: string | null;
  comment_body: string | null;
  call_id: string | null;
};

/** A profile as someone else sees it. */
export type ProfileView = Profile & {
  /** They hide personal details and you aren't chatting: no city, bio or cover photo. */
  limited: boolean;
  topic_count: number;
  /** Their "Who can call me" lets you send call requests. */
  can_call: boolean;
  /** Your active chat with them, if any. */
  conversation_id: string | null;
};
