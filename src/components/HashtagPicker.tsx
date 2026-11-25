import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './icons';
import { T } from './ui';

export const HASHTAG_MAX = 5;

/** Ideas to tap, so nobody has to think up hashtags from nothing. */
export const HASHTAG_SUGGESTIONS = [
  'Dating', 'LanguageExchange', 'LanguageLessons', 'French', 'English', 'Spanish', 'Japanese',
  'JustChat', 'CantSleep', 'Careers', 'Startups', 'Movies', 'Books', 'Music', 'Cricket', 'Travel', 'Fitness', 'Gaming',
];

/** "#french lessons!" → "FrenchLessons": letters, numbers and _ only, each word capitalised, at most 24. */
export function cleanHashtag(raw: string) {
  return raw
    .replace(/^#+/, '')
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z0-9_]/g, ''))
    .filter(Boolean)
    .map((w, i, all) => (all.length > 1 ? w[0].toUpperCase() + w.slice(1) : w))
    .join('')
    .slice(0, 24);
}

/** Pick up to 5 hashtags: tap suggestions or type your own. */
export function HashtagPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { colors } = useTheme();
  const [draft, setDraft] = useState('');
  const has = (t: string) => value.some((v) => v.toLowerCase() === t.toLowerCase());
  const full = value.length >= HASHTAG_MAX;

  const add = (raw: string) => {
    const t = cleanHashtag(raw);
    if (t.length < 2 || has(t) || full) return;
    onChange([...value, t]);
  };
  const remove = (t: string) => onChange(value.filter((v) => v !== t));

  return (
    <View style={{ gap: 10 }}>
      <T variant="label">Interests</T>
      <T variant="small" muted>
        Add up to {HASHTAG_MAX} hashtags. They show on your card in People, so people know what to talk to you about.
      </T>

      {value.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {value.map((t) => (
            <Pressable
              key={t}
              accessibilityRole="button"
              accessibilityLabel={`Remove #${t}`}
              onPress={() => remove(t)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 12, paddingRight: 8, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.call }}
            >
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14, color: colors.onCall }}>#{t}</Text>
              <Icon name="close" size={14} color={colors.onCall} strokeWidth={2.4} />
            </Pressable>
          ))}
        </View>
      ) : null}

      {!full ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TextInput
            accessibilityLabel="Add a hashtag"
            value={draft}
            onChangeText={setDraft}
            placeholder="#YourOwnTag"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => {
              add(draft);
              setDraft('');
            }}
            maxLength={30}
            style={{
              flex: 1, height: 44, borderRadius: 14, paddingHorizontal: 14, backgroundColor: colors.fill,
              fontFamily: fonts.body, fontSize: 15, color: colors.text,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add"
            disabled={cleanHashtag(draft).length < 2}
            onPress={() => {
              add(draft);
              setDraft('');
            }}
            style={{ height: 44, paddingHorizontal: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, opacity: cleanHashtag(draft).length < 2 ? 0.5 : 1 }}
          >
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.text }}>Add</Text>
          </Pressable>
        </View>
      ) : (
        <T variant="small" muted>That’s {HASHTAG_MAX}. Tap one to remove it if you want to change.</T>
      )}

      <T variant="small" muted>Ideas</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {HASHTAG_SUGGESTIONS.filter((t) => !has(t)).map((t) => (
          <Pressable
            key={t}
            accessibilityRole="button"
            accessibilityLabel={`Add #${t}`}
            disabled={full}
            onPress={() => add(t)}
            style={{ paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.fill, opacity: full ? 0.4 : 1 }}
          >
            <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 13, color: colors.muted }}>#{t}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
