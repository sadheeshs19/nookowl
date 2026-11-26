import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { haptic } from '../lib/haptics';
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
  /** Age range from the slider (max AGE_MAX means "and older"). Nooks Plus only. */
  age: AgeRange | null;
};

export const NO_FILTER: PeopleFilter = { language: null, gender: null, age: null };

const KEY = 'people.filters';
// Earlier versions saved language and age separately; read those once so nothing is lost.
const OLD_LANG_KEY = 'people.filter.languages';
const OLD_AGE_KEY = 'people.filter.age';

export type AgeRange = { min: number; max: number };
/** The age slider runs from AGE_MIN to AGE_MAX; the top end means "and older". */
export const AGE_MIN = 18;
export const AGE_MAX = 60;

/** "22–35", or "45+" when the range runs to the top of the slider. */
export function ageLabel(r: AgeRange) {
  if (r.max >= AGE_MAX) return `${r.min}+`;
  return r.min === r.max ? `${r.min}` : `${r.min}–${r.max}`;
}

// Earlier versions picked one of these ranges and saved its label; read them as slider ranges.
const OLD_AGE_RANGES: (AgeRange & { label: string })[] = [
  { label: '18–24', min: 18, max: 24 },
  { label: '25–34', min: 25, max: 34 },
  { label: '35–44', min: 35, max: 44 },
  { label: '45+', min: 45, max: AGE_MAX },
];

function readAge(v: unknown): AgeRange | null {
  if (typeof v === 'string') {
    const r = OLD_AGE_RANGES.find((o) => o.label === v);
    return r ? { min: r.min, max: r.max } : null;
  }
  if (v && typeof v === 'object' && typeof (v as AgeRange).min === 'number' && typeof (v as AgeRange).max === 'number') {
    const { min, max } = v as AgeRange;
    return { min: Math.max(AGE_MIN, min), max: Math.min(AGE_MAX, max) };
  }
  return null;
}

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
        const f = JSON.parse(v) as Partial<PeopleFilter> & { age?: unknown };
        setSaved({ language: f.language ?? null, gender: f.gender ?? null, age: readAge(f.age) });
        return;
      }
      const [langs, age] = await Promise.all([AsyncStorage.getItem(OLD_LANG_KEY), AsyncStorage.getItem(OLD_AGE_KEY)]);
      const firstLang = langs ? (JSON.parse(langs) as unknown[]).find((x): x is string => typeof x === 'string') : undefined;
      setSaved({ language: firstLang ?? null, gender: null, age: readAge(age) });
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

/** Plain-words summary of a filter, e.g. "English first · Women · 22–35". Empty when nothing is set. */
export function describeFilter(f: PeopleFilter) {
  return [f.language ? `${f.language} first` : null, GENDER_OPTIONS.find((g) => g.key === f.gender && g.key)?.label, f.age ? ageLabel(f.age) : null].filter(Boolean).join(' · ');
}

/**
 * The cards to show, in order. Language is a priority, not a filter: people who speak the
 * chosen language come first, then everyone else, so you never run out of people to talk
 * to. (With no language chosen, people who share one of my languages come first.)
 * Gender and age (Nooks Plus) do filter: people who show that gender; people who show their
 * age and fall in the range (people who hide their age are left out, so it's never revealed).
 */
export function applyFilter(people: Profile[], f: PeopleFilter, mine: string[]) {
  const range = f.age;
  const year = new Date().getFullYear();
  let list = people.filter((p) => {
    if (f.gender && p.gender !== f.gender) return false;
    if (range) {
      // The People list sends `age` only when the person shows it; profiles loaded
      // elsewhere carry birth_year instead.
      const age = p.show_age === false ? null : (p.age ?? (p.birth_year ? year - p.birth_year : null));
      if (age == null || age < range.min || (range.max < AGE_MAX && age > range.max)) return false;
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
}: {
  visible: boolean;
  value: PeopleFilter;
  onChange: (f: PeopleFilter) => void;
  onClose: () => void;
  hasPass: boolean;
  /** Opens the Nooks Plus screen. */
  onGetPlus: () => void;
  myLanguages: string[];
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
                <AgeSlider value={value.age} onChange={(age) => onChange({ ...value, age })} />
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

          <Button title="Show people" onPress={close} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const THUMB = 28;

/**
 * Age range slider with two handles. Drag either end (or tap the track to move the nearest one).
 * The whole range means "any age" (saved as null). The filter updates when you let go.
 */
function AgeSlider({ value, onChange }: { value: AgeRange | null; onChange: (v: AgeRange | null) => void }) {
  const { colors } = useTheme();
  const [lo, setLo] = useState(value?.min ?? AGE_MIN);
  const [hi, setHi] = useState(value?.max ?? AGE_MAX);
  const [w, setW] = useState(0);
  const track = useRef<ComponentRef<typeof View>>(null);
  const trackLeft = useRef(0);

  // Follow outside changes (Reset).
  useEffect(() => {
    setLo(value?.min ?? AGE_MIN);
    setHi(value?.max ?? AGE_MAX);
  }, [value?.min, value?.max]);

  // The pan handlers are made once, so they read the latest values from here.
  const live = useRef({ lo, hi, w, onChange });
  live.current = { lo, hi, w, onChange };
  const drag = useRef<{ which: 'lo' | 'hi' | null; startX: number }>({ which: null, startX: 0 });

  const span = AGE_MAX - AGE_MIN;
  const toX = (age: number) => ((age - AGE_MIN) / span) * w;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { lo: l, hi: h, w: width } = live.current;
        const x = e.nativeEvent.pageX - trackLeft.current;
        const dl = Math.abs(x - ((l - AGE_MIN) / span) * width);
        const dh = Math.abs(x - ((h - AGE_MIN) / span) * width);
        // Both handles in the same spot: wait for the first move to tell which way.
        drag.current = { which: l === h ? null : dl <= dh ? 'lo' : 'hi', startX: x };
      },
      onPanResponderMove: (e, g) => {
        const { lo: l, hi: h, w: width } = live.current;
        if (!width) return;
        if (!drag.current.which) {
          if (Math.abs(g.dx) < 2) return;
          drag.current.which = g.dx < 0 ? 'lo' : 'hi';
        }
        const x = drag.current.startX + g.dx;
        const age = Math.max(AGE_MIN, Math.min(AGE_MAX, Math.round(AGE_MIN + (x / width) * span)));
        if (drag.current.which === 'lo') {
          const next = Math.min(age, h);
          if (next !== l) { setLo(next); haptic.select(); }
        } else {
          const next = Math.max(age, l);
          if (next !== h) { setHi(next); haptic.select(); }
        }
      },
      onPanResponderRelease: () => {
        const { lo: l, hi: h, onChange: done } = live.current;
        done(l === AGE_MIN && h === AGE_MAX ? null : { min: l, max: h });
      },
    }),
  ).current;

  const step = (which: 'lo' | 'hi', by: number) => {
    const l = which === 'lo' ? Math.max(AGE_MIN, Math.min(hi, lo + by)) : lo;
    const h = which === 'hi' ? Math.min(AGE_MAX, Math.max(lo, hi + by)) : hi;
    setLo(l);
    setHi(h);
    onChange(l === AGE_MIN && h === AGE_MAX ? null : { min: l, max: h });
  };

  const label = lo === AGE_MIN && hi === AGE_MAX ? 'Any age' : ageLabel({ min: lo, max: hi });

  const thumb = (which: 'lo' | 'hi', age: number) => (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={which === 'lo' ? 'Youngest age' : 'Oldest age'}
      accessibilityValue={{ text: which === 'hi' && age >= AGE_MAX ? `${AGE_MAX} and older` : String(age) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(which, e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      pointerEvents="none"
      style={{
        // Absolute positions start at the padded box's edge, so the handle's centre lands on the track at toX(age).
        position: 'absolute', top: (44 - THUMB) / 2, left: toX(age),
        width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: '#FFFFFF',
        borderWidth: 2, borderColor: colors.accent,
        shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 3,
      }}
    />
  );

  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontFamily: fonts.displaySemi, fontSize: 20, color: colors.text }}>{label}</Text>
      {/* The handles' centres run along the inner track (inset by half a handle on each side). */}
      <View {...pan.panHandlers} style={{ height: 44, justifyContent: 'center', paddingHorizontal: THUMB / 2 }}>
        <View
          ref={track}
          onLayout={(e) => {
            setW(e.nativeEvent.layout.width);
            track.current?.measureInWindow((x: number) => { trackLeft.current = x; });
          }}
          style={{ height: 6, borderRadius: 3, backgroundColor: colors.fill }}
        >
          <View style={{ position: 'absolute', left: toX(lo), width: Math.max(0, toX(hi) - toX(lo)), height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
        </View>
        {w ? thumb('lo', lo) : null}
        {w ? thumb('hi', hi) : null}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T variant="small" muted>{AGE_MIN}</T>
        <T variant="small" muted>{AGE_MAX}+</T>
      </View>
    </View>
  );
}
