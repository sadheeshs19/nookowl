import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from './icons';
import { NooksPlusBadge } from './NooksPlus';
import { Button, Chip, T } from './ui';
import { LANGUAGES } from '../lib/languages';
import type { Profile } from '../lib/types';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

/** Who to show on People → Discover. Each part is optional; null means "any". */
export type PeopleFilter = {
  language: string | null;
  gender: 'woman' | 'man' | 'nonbinary' | null;
  /** One of AGE_RANGES' labels. Nooks Plus only. */
  age: string | null;
};

export const NO_FILTER: PeopleFilter = { language: null, gender: null, age: null };

const KEY = 'people.filters';
// Earlier versions saved language and age separately; read those once so nothing is lost.
const OLD_LANG_KEY = 'people.filter.languages';
const OLD_AGE_KEY = 'people.filter.age';

type AgeRange = { label: string; min: number; max: number };
export const AGE_RANGES: AgeRange[] = [
  { label: '18–24', min: 18, max: 24 },
  { label: '25–34', min: 25, max: 34 },
  { label: '35–44', min: 35, max: 44 },
  { label: '45+', min: 45, max: 200 },
];

const GENDER_OPTIONS: { key: PeopleFilter['gender']; label: string }[] = [
  { key: null, label: 'Anyone' },
  { key: 'woman', label: 'Women' },
  { key: 'man', label: 'Men' },
  { key: 'nonbinary', label: 'Non-binary' },
];

/**
 * The saved filter, remembered on this phone. The age part only counts while the person
 * has Nooks Plus; it comes back on its own if they get Nooks Plus again.
 */
export function usePeopleFilter(hasPass: boolean) {
  const [saved, setSaved] = useState<PeopleFilter>(NO_FILTER);
  useEffect(() => {
    (async () => {
      const v = await AsyncStorage.getItem(KEY);
      if (v) {
        const f = JSON.parse(v) as Partial<PeopleFilter>;
        setSaved({ language: f.language ?? null, gender: f.gender ?? null, age: f.age ?? null });
        return;
      }
      const [langs, age] = await Promise.all([AsyncStorage.getItem(OLD_LANG_KEY), AsyncStorage.getItem(OLD_AGE_KEY)]);
      const firstLang = langs ? (JSON.parse(langs) as unknown[]).find((x): x is string => typeof x === 'string') : undefined;
      setSaved({ language: firstLang ?? null, gender: null, age: AGE_RANGES.some((r) => r.label === age) ? age : null });
    })().catch(() => {});
  }, []);
  const change = (f: PeopleFilter) => {
    setSaved(f);
    AsyncStorage.setItem(KEY, JSON.stringify(f)).catch(() => {});
  };
  // Gender and age only count while Nooks Plus is on; they come back if it's on again.
  const filter = useMemo(() => (hasPass ? saved : { ...saved, gender: null, age: null }), [saved, hasPass]);
  return { filter, saved, change };
}

/** Plain-words summary of a filter, e.g. "English first · Women · 25–34". Empty when nothing is set. */
export function describeFilter(f: PeopleFilter) {
  return [f.language ? `${f.language} first` : null, GENDER_OPTIONS.find((g) => g.key === f.gender && g.key)?.label, f.age].filter(Boolean).join(' · ');
}

/**
 * The cards to show, in order. Language is a priority, not a filter: people who speak the
 * chosen language come first, then everyone else, so you never run out of people to talk
 * to. (With no language chosen, people who share one of my languages come first.)
 * Gender and age (Nooks Plus) do filter: people who show that gender; people who show their
 * age and fall in the range (people who hide their age are left out, so it's never revealed).
 */
export function applyFilter(people: Profile[], f: PeopleFilter, mine: string[]) {
  const range = AGE_RANGES.find((r) => r.label === f.age);
  const year = new Date().getFullYear();
  let list = people.filter((p) => {
    if (f.gender && p.gender !== f.gender) return false;
    if (range) {
      // The People list sends `age` only when the person shows it; profiles loaded
      // elsewhere carry birth_year instead.
      const age = p.show_age === false ? null : (p.age ?? (p.birth_year ? year - p.birth_year : null));
      if (age == null || age < range.min || age > range.max) return false;
    }
    return true;
  });
  const first = f.language ? [f.language] : mine;
  if (first.length) {
    const speaks = (p: Profile) => p.languages.some((l) => first.includes(l));
    list = [...list.filter(speaks), ...list.filter((p) => !speaks(p))];
  }
  return list;
}

/** One sheet with every People filter: language (a dropdown, free), and gender and age (Nooks Plus). */
export function FilterSheet({
  visible,
  value,
  onChange,
  onClose,
  hasPass,
  onGetPlus,
  myLanguages,
  matches,
}: {
  visible: boolean;
  value: PeopleFilter;
  onChange: (f: PeopleFilter) => void;
  onClose: () => void;
  hasPass: boolean;
  /** Opens the Nooks Plus screen. */
  onGetPlus: () => void;
  myLanguages: string[];
  /** How many people the current filter shows. */
  matches: number;
}) {
  const { colors } = useTheme();
  const [langOpen, setLangOpen] = useState(false);
  const [q, setQ] = useState('');

  const languages = useMemo(() => {
    const s = q.trim().toLowerCase();
    const all = s ? LANGUAGES.filter((l) => l.toLowerCase().includes(s)) : LANGUAGES;
    // My own languages first: they're the ones people pick most.
    return [...all.filter((l) => myLanguages.includes(l)), ...all.filter((l) => !myLanguages.includes(l))];
  }, [q, myLanguages]);

  const pickLanguage = (l: string | null) => {
    onChange({ ...value, language: l });
    setLangOpen(false);
    setQ('');
  };

  const close = () => {
    setLangOpen(false);
    setQ('');
    onClose();
  };

  const isSet = !!(value.language || (hasPass && (value.gender || value.age)));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close filters" onPress={close} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} />
      <SafeAreaView edges={['bottom']} style={{ backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '88%' }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 20 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T variant="title" style={{ flex: 1, fontSize: 22 }}>Filters</T>
            {isSet ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => onChange(NO_FILTER)}>
                <T variant="small" style={{ color: colors.accentText }}>Reset</T>
              </Pressable>
            ) : null}
          </View>

          {/* Language: a dropdown */}
          <View style={{ gap: 8 }}>
            <T variant="label">Show first</T>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Language: ${value.language ?? 'any language'}`}
              accessibilityState={{ expanded: langOpen }}
              onPress={() => setLangOpen((o) => !o)}
              style={{
                flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14,
                borderRadius: 14, borderWidth: 0.5, borderColor: colors.border2, backgroundColor: colors.card,
              }}
            >
              <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 16, color: value.language ? colors.text : colors.muted }}>
                {value.language ? `People who speak ${value.language}` : 'Any language'}
              </Text>
              <View style={{ transform: [{ rotate: langOpen ? '180deg' : '0deg' }] }}>
                <Icon name="chevronDown" size={18} color={colors.muted} />
              </View>
            </Pressable>
            {langOpen ? (
              <View style={{ borderRadius: 14, borderWidth: 0.5, borderColor: colors.border2, backgroundColor: colors.card, overflow: 'hidden' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 44, borderBottomWidth: 0.5, borderBottomColor: colors.border }}>
                  <Icon name="search" size={16} color={colors.muted} />
                  <TextInput
                    value={q}
                    onChangeText={setQ}
                    placeholder="Search languages"
                    placeholderTextColor={colors.muted}
                    autoCorrect={false}
                    accessibilityLabel="Search languages"
                    style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.text }}
                  />
                </View>
                <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                  {[null, ...languages].map((l) => {
                    const selected = value.language === l;
                    return (
                      <Pressable
                        key={l ?? 'any'}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => pickLanguage(l)}
                        style={({ pressed }) => ({
                          flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 14,
                          backgroundColor: pressed ? colors.fill : 'transparent',
                        })}
                      >
                        <Text style={{ flex: 1, fontFamily: selected ? fonts.bodySemi : fonts.body, fontSize: 15, color: colors.text }}>
                          {l ?? 'Any language'}
                        </Text>
                        {l && myLanguages.includes(l) ? <T variant="small" muted>You speak it  </T> : null}
                        {selected ? <Icon name="check" size={18} color={colors.accentText} /> : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
          </View>

          <T variant="small" muted style={{ marginTop: -12 }}>
            {value.language
              ? `People who speak ${value.language} come first, then everyone else, so you never run out of people.`
              : 'People who share a language with you come first.'}
          </T>

          {/* Gender and age: Nooks Plus */}
          {hasPass ? (
            <>
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T variant="label">Gender</T>
                  <NooksPlusBadge size={18} />
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {GENDER_OPTIONS.map((g) => (
                    <Chip key={g.label} label={g.label} selected={value.gender === g.key} onPress={() => onChange({ ...value, gender: g.key })} />
                  ))}
                </View>
              </View>
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T variant="label">Age</T>
                  <NooksPlusBadge size={18} />
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <Chip label="Any age" selected={!value.age} onPress={() => onChange({ ...value, age: null })} />
                  {AGE_RANGES.map((r) => (
                    <Chip key={r.label} label={r.label} selected={value.age === r.label} onPress={() => onChange({ ...value, age: r.label })} />
                  ))}
                </View>
                <T variant="small" muted>Only people who show their age on their profile are included.</T>
              </View>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Filter by gender and age with Nooks Plus"
              onPress={onGetPlus}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.noticeBg }}
            >
              <Icon name="lock" size={18} color={colors.noticeFg} />
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T variant="label" style={{ color: colors.noticeFg }}>Gender and age</T>
                  <NooksPlusBadge size={18} />
                </View>
                <T variant="small" style={{ color: colors.noticeFg }}>Filter who you see with Nooks Plus</T>
              </View>
              <Icon name="chevronRight" size={18} color={colors.noticeFg} />
            </Pressable>
          )}

          <Button title={matches === 1 ? 'Show 1 person' : `Show ${matches} people`} onPress={close} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
