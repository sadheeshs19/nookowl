import { track } from './analytics';
import { pickChatPhoto } from './images';
import { supabase } from './supabase';
import type {
  Call,
  CallRequest,
  Conversation,
  Credits, Invite,
  ConversationListItem,
  AdminReport,
  FeedTopic,
  HootForMe,
  HootState,
  Message,
  Profile,
  ProfileView,
  TopicComment,
} from './types';

async function me(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Not signed in');
  return id;
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

// ---------------------------------------------------------------- profiles
/** My own full profile, or someone else's profile with their privacy rules applied. */
export async function getProfile(id: string): Promise<Profile | null> {
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id === id) {
    const rows = check(await supabase.rpc('get_my_profile')) as Profile[];
    return rows[0] ?? null;
  }
  return getProfileView(id);
}

export type ProfileStats = { calls: number; likes: number; rating: number | null; ratings: number };

/** Ratings below this many show as "New", so no one rating can be worked out from the average. */
export const MIN_RATINGS = 3;

/** Calls they've had (answered, either side), likes on their topics, and their average call rating. */
export async function getProfileStats(id: string): Promise<ProfileStats | null> {
  const rows = check(await supabase.rpc('get_profile_stats', { target: id })) as Record<string, number | string | null>[];
  const r = rows[0];
  if (!r) return null;
  return { calls: Number(r.calls), likes: Number(r.likes), rating: r.rating == null ? null : Number(r.rating), ratings: Number(r.ratings ?? 0) };
}

/** "4.8 ★", or "New" until there are enough ratings to show. */
export function ratingText(s: ProfileStats) {
  return s.rating != null && s.ratings >= MIN_RATINGS ? `${s.rating.toFixed(1)} ★` : 'New';
}

/** Someone's profile page. `limited` means it's private and you only see the basics. */
export async function getProfileView(id: string): Promise<ProfileView | null> {
  const rows = check(await supabase.rpc('get_profile_view', { target: id })) as ProfileView[];
  return rows[0] ?? null;
}

export async function saveProfile(p: Omit<Profile, 'created_at' | 'avatar_path' | 'cover_path' | 'who_can_call' | 'is_private' | 'age'>) {
  check(await supabase.from('profiles').insert(p));
}

/** Talk to me about, bio, country, city, languages and interests. */
export async function updateProfileDetails(d: { hashtags?: string[]; talk_about?: string | null; bio: string | null; country: string | null; city: string | null; languages: string[]; interests: string[] }) {
  const id = await me();
  check(await supabase.from('profiles').update(d).eq('id', id));
}

export async function setShowAge(show_age: boolean) {
  const id = await me();
  check(await supabase.from('profiles').update({ show_age }).eq('id', id));
}

export async function setPrivateProfile(is_private: boolean) {
  const id = await me();
  check(await supabase.from('profiles').update({ is_private }).eq('id', id));
}

/** Saves a new profile picture or cover image (or removes it with null). */
export async function setProfileImage(kind: 'avatar' | 'cover', path: string | null) {
  const id = await me();
  check(await supabase.from('profiles').update(kind === 'avatar' ? { avatar_path: path } : { cover_path: path }).eq('id', id));
}

export async function setGender(gender: Profile['gender']) {
  const id = await me();
  check(await supabase.from('profiles').update({ gender }).eq('id', id));
}

export async function setAllowCardChats(allow_card_chats: boolean) {
  const id = await me();
  check(await supabase.from('profiles').update({ allow_card_chats }).eq('id', id));
}

export async function setWhoCanCall(who_can_call: Profile['who_can_call']) {
  const id = await me();
  check(await supabase.from('profiles').update({ who_can_call }).eq('id', id));
}

export async function setOpenToCalls(open: boolean) {
  const id = await me();
  check(await supabase.from('profiles').update({ open_to_calls: open }).eq('id', id));
}

/** Nooks Plus incognito: hidden from People, visits not recorded. Only works while Nooks Plus (not the free-calls reward) is active. */
export async function setIncognito(on: boolean) {
  const id = await me();
  check(await supabase.from('profiles').update({ incognito: on }).eq('id', id));
}

export async function isUsernameTaken(username: string, exceptId?: string) {
  const rows = check(
    await supabase.from('profiles').select('id').ilike('username', username).limit(1),
  ) as { id: string }[];
  return rows.some((r) => r.id !== exceptId);
}

// ---------------------------------------------------------------- topics
export async function getFeed(q?: string, onlyUser?: string): Promise<FeedTopic[]> {
  return check(
    await supabase.rpc('get_topic_feed', { q: q?.trim() || null, only_user: onlyUser ?? null }),
  ) as FeedTopic[];
}

export async function getTrendingTags(): Promise<string[]> {
  const rows = check(await supabase.rpc('get_trending_tags')) as { tag: string }[];
  return rows.map((r) => r.tag);
}

export async function postTopic(body: string, tags: string[], style: string = 'plain', mood: string | null = null, allowNotes = false) {
  const user_id = await me();
  check(await supabase.from('topics').insert({ user_id, body: body.trim(), tags, style, mood, allow_notes: allowNotes }));
  track('topic_posted', { tags: tags.length, notes_allowed: allowNotes });
}

export async function deleteTopic(id: string) {
  check(await supabase.from('topics').delete().eq('id', id));
}

export async function setLiked(topicId: string, liked: boolean) {
  const user_id = await me();
  if (liked) {
    check(await supabase.from('topic_likes').upsert({ topic_id: topicId, user_id }));
  } else {
    check(await supabase.from('topic_likes').delete().eq('topic_id', topicId).eq('user_id', user_id));
  }
}

export async function getComments(topicId: string): Promise<TopicComment[]> {
  return check(
    await supabase
      .from('topic_comments')
      .select('*, author:profiles!topic_comments_user_id_fkey(username, avatar_path)')
      .eq('topic_id', topicId)
      .order('created_at', { ascending: true }),
  ) as TopicComment[];
}

/** Deletes a comment: your own, or any comment on your own topic. */
export async function deleteComment(commentId: string) {
  const rows = check(await supabase.from('topic_comments').delete().eq('id', commentId).select('id')) as { id: string }[];
  if (!rows.length) throw new Error('This comment can’t be deleted.');
}

export async function addComment(topicId: string, body: string) {
  const user_id = await me();
  check(await supabase.from('topic_comments').insert({ topic_id: topicId, user_id, body: body.trim() }));
}

// ---------------------------------------------------------------- people
/** How many people one page of the People deck holds. */
export const PEOPLE_PAGE = 50;

/**
 * One page of the People deck: people open to calls whose "Who can call me" lets me in,
 * minus anyone I swiped in the last 3 days, asked to talk (still waiting) or already chat with.
 * `exclude` = people already in my deck, to get the next page.
 */
export async function getPeopleOpenToCalls(exclude: string[] = []): Promise<Profile[]> {
  await me();
  const res = await supabase.rpc('get_people_page', { exclude, lim: PEOPLE_PAGE });
  // Server not updated yet: fall back to the old first-page list.
  if (res.error && /get_people_page/.test(res.error.message)) {
    return exclude.length ? [] : (check(await supabase.rpc('get_people_for_me')) as Profile[]);
  }
  return check(res) as Profile[];
}

/** Left swipe on People: they stay out of my deck for 3 days. */
export async function passPerson(id: string) {
  check(await supabase.rpc('pass_person', { target: id }));
}

/** Puts the people I passed back in my People deck. Returns how many came back. */
export async function restorePassedPeople(): Promise<number> {
  return (check(await supabase.rpc('restore_passed')) as number | null) ?? 0;
}

// ---------------------------------------------------------------- call requests
export async function sendCallRequest(toId: string, note?: string) {
  const from_id = await me();
  check(await supabase.from('call_requests').insert({ from_id, to_id: toId, note: note?.trim() || null }));
  track('call_request_sent');
}

export async function getCallRequests(): Promise<{ received: CallRequest[]; sent: CallRequest[] }> {
  const id = await me();
  const rows = check(
    await supabase
      .from('call_requests')
      .select(
        '*, from_profile:profiles!call_requests_from_id_fkey(username, avatar_path), to_profile:profiles!call_requests_to_id_fkey(username, avatar_path)',
      )
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .or(`from_id.eq.${id},to_id.eq.${id}`)
      .order('created_at', { ascending: false }),
  ) as CallRequest[];
  return {
    received: rows.filter((r) => r.to_id === id),
    sent: rows.filter((r) => r.from_id === id),
  };
}

export async function declineCallRequest(id: string) {
  check(await supabase.from('call_requests').update({ status: 'declined' }).eq('id', id));
  track('call_request_declined');
}

export async function cancelCallRequest(id: string) {
  check(await supabase.from('call_requests').update({ status: 'cancelled' }).eq('id', id));
}

/** Accepting a request starts the call right away; the requester is the caller. */
export async function acceptCallRequest(req: CallRequest): Promise<Call> {
  const id = await me();
  check(await supabase.from('call_requests').update({ status: 'accepted' }).eq('id', req.id));
  const call = check(
    await supabase
      .from('calls')
      // Rings the person who sent the request; their minutes start when they pick up.
      .insert({ caller_id: req.from_id, callee_id: id, rings_caller: true })
      .select('*')
      .single(),
  ) as Call;
  track('call_request_accepted');
  return call;
}

// ---------------------------------------------------------------- calls
export async function startCall(calleeId: string): Promise<Call> {
  const caller_id = await me();
  const call = check(
    await supabase.from('calls').insert({ caller_id, callee_id: calleeId }).select('*').single(),
  ) as Call;
  track('call_started');
  return call;
}

export async function getCall(id: string): Promise<Call | null> {
  return check(await supabase.from('calls').select('*').eq('id', id).maybeSingle()) as Call | null;
}

export async function setCallStatus(id: string, status: Call['status']) {
  const patch: Partial<Call> = { status };
  if (status === 'accepted') patch.accepted_at = new Date().toISOString();
  if (status === 'ended' || status === 'declined' || status === 'missed') patch.ended_at = new Date().toISOString();
  check(await supabase.from('calls').update(patch).eq('id', id));
}

export async function rateCall(call: Call, rating: number) {
  const id = await me();
  const field = call.caller_id === id ? 'caller_rating' : 'callee_rating';
  check(await supabase.from('calls').update({ [field]: rating }).eq('id', call.id));
}

export async function getAgoraToken(
  callId: string,
): Promise<{ token: string; channel: string; appId: string; secondsLeft: number }> {
  const { data, error } = await supabase.functions.invoke('agora-token', { body: { callId } });
  if (error) {
    // The function explains what went wrong in its JSON body.
    const ctx = (error as { context?: Response }).context;
    const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? error.message);
  }
  return data as { token: string; channel: string; appId: string; secondsLeft: number };
}

// ---------------------------------------------------------------- credits
export async function getCredits(): Promise<Credits> {
  const rows = check(await supabase.rpc('get_credits')) as Credits[];
  return rows[0];
}

export async function getMyInvite(): Promise<Invite> {
  const rows = check(await supabase.rpc('get_my_invite')) as Invite[];
  return rows[0];
}

/** Uses a friend's invite code. Returns the friend's nickname. */
export async function redeemInvite(code: string): Promise<string> {
  const friend = check(await supabase.rpc('redeem_invite', { p_code: code.trim().toUpperCase() })) as string;
  track('invite_code_used');
  return friend;
}

export async function claimAdReward(): Promise<Credits> {
  const rows = check(await supabase.rpc('claim_ad_reward')) as Credits[];
  return rows[0];
}

// ---------------------------------------------------------------- push
export async function savePushToken(token: string) {
  const user_id = await me();
  check(await supabase.from('push_tokens').upsert({ user_id, token, updated_at: new Date().toISOString() }));
}

export async function deletePushToken() {
  const user_id = await me();
  check(await supabase.from('push_tokens').delete().eq('user_id', user_id));
}

export async function findRingingCallForMe(): Promise<Call | null> {
  const id = await me();
  const since = new Date(Date.now() - 45000).toISOString();
  const rows = check(
    await supabase
      .from('calls')
      .select('*')
      .or(`and(callee_id.eq.${id},rings_caller.eq.false),and(caller_id.eq.${id},rings_caller.eq.true)`)
      .eq('status', 'ringing')
      .gt('created_at', since)
      .order('created_at', { ascending: false })
      .limit(1),
  ) as Call[];
  return rows[0] ?? null;
}

// ---------------------------------------------------------------- conversations
export async function findConversation(otherId: string): Promise<Conversation | null> {
  const id = await me();
  const rows = check(
    await supabase
      .from('conversations')
      .select('*')
      .or(`and(user_a.eq.${id},user_b.eq.${otherId}),and(user_a.eq.${otherId},user_b.eq.${id})`)
      .limit(1),
  ) as Conversation[];
  return rows[0] ?? null;
}

export async function getOrStartConversation(otherId: string): Promise<Conversation> {
  const existing = await findConversation(otherId);
  if (existing) return existing;
  const id = await me();
  return check(
    await supabase
      .from('conversations')
      .insert({ user_a: id, user_b: otherId, created_by: id })
      .select('*')
      .single(),
  ) as Conversation;
}

/** After a good call, both people chose to stay in touch: the chat is active right away. */
export async function activateConversationWith(otherId: string): Promise<Conversation> {
  const conv = await getOrStartConversation(otherId);
  if (conv.status !== 'active') {
    check(await supabase.from('conversations').update({ status: 'active' }).eq('id', conv.id));
  }
  return { ...conv, status: 'active' };
}

export async function getConversation(id: string): Promise<Conversation | null> {
  return check(await supabase.from('conversations').select('*').eq('id', id).maybeSingle()) as Conversation | null;
}

export async function setConversationStatus(id: string, status: Conversation['status']) {
  check(await supabase.from('conversations').update({ status }).eq('id', id));
}

export async function listConversations(): Promise<ConversationListItem[]> {
  const id = await me();
  const rows = check(
    await supabase
      .from('conversations')
      .select(
        '*, a:profiles!conversations_user_a_fkey(id, username, avatar_path), b:profiles!conversations_user_b_fkey(id, username, avatar_path), messages(id, conversation_id, sender_id, body, audio_path, audio_ms, image_path, gift, created_at)',
      )
      .neq('status', 'ignored')
      .order('last_message_at', { ascending: false })
      .order('created_at', { referencedTable: 'messages', ascending: false })
      .limit(1, { referencedTable: 'messages' }),
  ) as (Conversation & {
    // Null when that profile is hidden from me: after either of us blocks the other,
    // the chat row is still mine but their profile isn't readable any more.
    a: { id: string; username: string; avatar_path: string | null } | null;
    b: { id: string; username: string; avatar_path: string | null } | null;
    messages: Message[] | null;
  })[];
  // Chats I deleted stay hidden until a newer message arrives.
  const clears = await myConversationClears();
  const list: ConversationListItem[] = [];
  for (const { a, b, messages, ...c } of rows) {
    const cleared = clears.get(c.id);
    if (cleared && new Date(c.last_message_at).getTime() <= new Date(cleared).getTime()) continue;
    const other = c.user_a === id ? b : a;
    // Leave out chats with someone I blocked or who blocked me (their profile comes back null).
    // Showing them crashed the Inbox.
    if (!other) continue;
    list.push({ ...c, other, last: messages?.[0] ?? null });
  }
  return list;
}

/** When I deleted each chat (conversation id → time). Empty before the migration is run. */
async function myConversationClears(): Promise<Map<string, string>> {
  const { data, error } = await supabase.from('conversation_clears').select('conversation_id, cleared_at');
  if (error || !data) return new Map();
  return new Map(data.map((r) => [r.conversation_id as string, r.cleared_at as string]));
}

/** Deletes a chat for me only: it leaves my Inbox and its history is cleared for me. */
export async function clearConversation(conversationId: string) {
  check(await supabase.rpc('clear_conversation', { conv: conversationId }));
}

export async function listMessages(conversationId: string): Promise<Message[]> {
  // If I deleted this chat before, only show what came after.
  const cleared = (await myConversationClears()).get(conversationId);
  let q = supabase.from('messages').select('*').eq('conversation_id', conversationId);
  if (cleared) q = q.gt('created_at', cleared);
  return check(await q.order('created_at', { ascending: true }).limit(200)) as Message[];
}

export async function sendText(conversationId: string, body: string) {
  const sender_id = await me();
  check(await supabase.from('messages').insert({ conversation_id: conversationId, sender_id, body: body.trim() }));
}

export async function sendVoiceNote(conversationId: string, fileUri: string, durationMs: number) {
  const sender_id = await me();
  const bytes = await (await fetch(fileUri)).arrayBuffer();
  const path = `${conversationId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.m4a`;
  const up = await supabase.storage.from('voice-notes').upload(path, bytes, { contentType: 'audio/mp4' });
  if (up.error) throw new Error(up.error.message);
  check(
    await supabase
      .from('messages')
      .insert({ conversation_id: conversationId, sender_id, audio_path: path, audio_ms: Math.round(durationMs) }),
  );
}

/**
 * Picks a photo from the library and sends it in a chat. Only works in accepted chats
 * (the server refuses photos in message requests). Returns false if they cancelled.
 */
export async function sendChatPhoto(conversationId: string): Promise<boolean> {
  const sender_id = await me();
  const photo = await pickChatPhoto();
  if (!photo) return false;
  const bytes = await (await fetch(photo.uri)).arrayBuffer();
  const path = `${conversationId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const up = await supabase.storage.from('chat-images').upload(path, bytes, { contentType: 'image/jpeg' });
  if (up.error) throw new Error(up.error.message);
  check(
    await supabase
      .from('messages')
      .insert({ conversation_id: conversationId, sender_id, image_path: path, image_w: photo.width, image_h: photo.height }),
  );
  return true;
}

/** A short-lived link to a chat photo (the bucket is private to the two people in the chat). */
export async function chatPhotoUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('chat-images').createSignedUrl(path, 60 * 60);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export async function voiceNoteUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('voice-notes').createSignedUrl(path, 60 * 60);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

// ---------------------------------------------------------------- safety
export async function report(target: { userId?: string; topicId?: string; callId?: string }, reason: string) {
  const reporter_id = await me();
  check(
    await supabase.from('reports').insert({
      reporter_id,
      target_user_id: target.userId ?? null,
      topic_id: target.topicId ?? null,
      call_id: target.callId ?? null,
      reason,
    }),
  );
}

export async function block(userId: string) {
  const blocker_id = await me();
  check(await supabase.from('blocks').upsert({ blocker_id, blocked_id: userId }));
}

// ---------------------------------------------------------------- hoots
export async function getHootState(otherId: string): Promise<HootState> {
  const rows = check(await supabase.rpc('get_hoot_state', { other: otherId })) as HootState[];
  return rows[0];
}

/** Hoots someone. Throws a friendly message if it isn't allowed right now. */
export async function sendHoot(otherId: string): Promise<HootState> {
  const rows = check(await supabase.rpc('send_hoot', { other: otherId })) as HootState[];
  return rows[0];
}

export async function listHootsForMe(): Promise<HootForMe[]> {
  return check(await supabase.rpc('list_hoots_for_me')) as HootForMe[];
}

// ---------------------------------------------------------------- notifications
export type AppNotification = {
  id: string;
  kind: 'like' | 'comment' | 'request_accepted' | 'missed_call' | 'five_stars' | 'gift';
  created_at: string;
  read_at: string | null;
  actor_id: string;
  username: string;
  avatar_path: string | null;
  topic_id: string | null;
  topic_body: string | null;
  /** The start of the comment, or which gift it was. */
  preview: string | null;
  gift_id: string | null;
};

/** My notifications for the Alerts tab, newest first (likes, comments, accepted requests, missed calls, gifts). */
export async function listNotifications(): Promise<AppNotification[]> {
  return check(await supabase.rpc('list_notifications_v2')) as AppNotification[];
}

/** How many notifications I haven't seen yet. */
export async function unreadNotificationCount(): Promise<number> {
  return (check(await supabase.rpc('unread_notification_count_v2')) as number) ?? 0;
}

/** Marks all my notifications as seen. */
export async function markNotificationsRead() {
  check(await supabase.rpc('mark_notifications_read'));
}

// ---------------------------------------------------------------- topic notes
/** A short private note someone sent me about one of my topics (Inbox → Notes). */
export type TopicNote = {
  id: string;
  body: string;
  created_at: string;
  read_at: string | null;
  from_id: string;
  username: string;
  avatar_path: string | null;
  topic_id: string;
  topic_body: string;
};

/** Sends a note to the author of a topic. */
export async function sendTopicNote(topicId: string, body: string) {
  check(await supabase.rpc('send_topic_note', { p_topic: topicId, p_body: body.trim() }));
}

/** Notes sent to me, newest first. */
export async function listTopicNotes(): Promise<TopicNote[]> {
  return check(await supabase.rpc('list_topic_notes')) as TopicNote[];
}

/** How many notes I haven't seen yet. */
export async function unreadTopicNoteCount(): Promise<number> {
  return (check(await supabase.rpc('unread_topic_note_count')) as number) ?? 0;
}

/** Marks all notes sent to me as seen. */
export async function markTopicNotesRead() {
  check(await supabase.rpc('mark_topic_notes_read'));
}

/** Removes a note someone sent me. */
export async function deleteTopicNote(id: string) {
  check(await supabase.from('topic_notes').delete().eq('id', id));
}

// ---------------------------------------------------------------- profile visitors
/** Without Nooks Plus, viewer_id, username, avatar_path and gender are null: you see when, not who. */
export type ProfileVisitor = {
  viewer_id: string | null;
  username: string | null;
  avatar_path: string | null;
  gender: import('./gender').Gender | null;
  visited_at: string;
};

/** Tells the server I'm here (powers "Online" / "Active 5 min ago"). */
export async function touchPresence() {
  check(await supabase.rpc('touch_presence'));
}

/** Friends (an accepted chat and a 5+ minute call together) call each other for free. */
export async function isFriend(other: string): Promise<boolean> {
  return !!check(await supabase.rpc('is_friend', { other }));
}

/** When my Nooks Plus (the premium tier) ends, or null if I don't have it. */
export async function getOwlPlus(): Promise<string | null> {
  return (check(await supabase.rpc('get_owl_plus')) as string | null) ?? null;
}

/** Where the phone remembers when I last opened Profile visitors, so newer visits show as "New". */
export const VISITORS_SEEN_KEY = 'visitors.seenAt';

/** Notes that I opened someone's profile (shows up in their visitors list). */
export async function recordProfileVisit(target: string) {
  check(await supabase.rpc('record_profile_visit', { target }));
}

/** People who looked at my profile in the last 30 days, most recent first. */
export async function listProfileVisitors(): Promise<ProfileVisitor[]> {
  return check(await supabase.rpc('list_profile_visitors')) as ProfileVisitor[];
}

// ---------------------------------------------------------------- account
/** Permanently deletes the signed-in account and everything linked to it, then signs out. */
export async function deleteMyAccount() {
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? error.message);
  }
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
}

// ---------------------------------------------------------------- moderation
export async function isAdmin(): Promise<boolean> {
  return (check(await supabase.rpc('is_admin')) as boolean) === true;
}

export async function adminListReports(): Promise<AdminReport[]> {
  return check(await supabase.rpc('admin_list_reports')) as AdminReport[];
}

export async function adminResolveReport(reportId: string, action: 'dismiss' | 'hide_content' | 'ban_user') {
  check(await supabase.rpc('admin_resolve_report', { p_report_id: reportId, p_action: action }));
}
