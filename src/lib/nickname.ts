const WORDS_A = ['calm', 'kind', 'quiet', 'sunny', 'cosy', 'gentle', 'happy', 'brave', 'bright', 'chill', 'warm', 'curious'];
const WORDS_B = ['owl', 'fox', 'panda', 'otter', 'koala', 'robin', 'tiger', 'whale', 'lark', 'bear', 'moth', 'finch'];

const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

/**
 * A nickname to start from at sign-up, like "calm.owl27", so people can just tap through.
 * It never uses their real name, and always fits the nickname rules.
 */
export function suggestNickname(): string {
  return `${pick(WORDS_A)}.${pick(WORDS_B)}${10 + Math.floor(Math.random() * 90)}`;
}
