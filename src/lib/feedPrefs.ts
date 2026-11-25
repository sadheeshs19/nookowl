import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FeedTopic } from './types';

// What someone told us about topics in their feed, kept on this phone.
// "Not interested" hides that topic and nudges its tags down; "Interested" nudges its tags up.
const KEY = 'feedPrefs.v1';
type Prefs = { hidden: string[]; tags: Record<string, number> };

let cache: Prefs | null = null;

async function getPrefs(): Promise<Prefs> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as Prefs) : { hidden: [], tags: {} };
  } catch {
    cache = { hidden: [], tags: {} };
  }
  return cache;
}

async function save(p: Prefs) {
  cache = p;
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // best-effort
  }
}

function nudge(p: Prefs, tags: string[], by: number) {
  for (const t of tags) {
    const k = t.toLowerCase();
    p.tags[k] = Math.max(-5, Math.min(5, (p.tags[k] ?? 0) + by));
  }
}

export async function markInterested(topic: FeedTopic) {
  const p = await getPrefs();
  nudge(p, topic.tags, 1);
  await save(p);
}

export async function markNotInterested(topic: FeedTopic) {
  const p = await getPrefs();
  nudge(p, topic.tags, -1);
  // Keep the list from growing forever.
  p.hidden = [topic.id, ...p.hidden.filter((id) => id !== topic.id)].slice(0, 500);
  await save(p);
}

/**
 * Leaves out hidden topics, then moves topics with tags you're interested in a little higher
 * (and ones you aren't a little lower). Otherwise the newest-first order stays as it was.
 */
export async function applyFeedPrefs(rows: FeedTopic[]): Promise<FeedTopic[]> {
  const p = await getPrefs();
  const hidden = new Set(p.hidden);
  const score = (t: FeedTopic) => t.tags.reduce((s, tag) => s + (p.tags[tag.toLowerCase()] ?? 0), 0);
  return rows
    .filter((t) => !hidden.has(t.id))
    .map((t, i) => ({ t, rank: i - score(t) * 3 }))
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.t);
}
