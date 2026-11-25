import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from './icons';
import { T } from './ui';
import { COUNTRIES, flagOf, phoneCountry } from '../lib/countries';
import { OwlIcon } from './OwlHero';
import { fonts } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

/** "Nooks" is the choice for people who'd rather not show a country: the owl instead of a flag. */
const NOOKS = { code: null as string | null, name: 'Nooks', note: 'Don’t show my country' };

/**
 * Where you're from, shown as a flag on your profile, or "Nooks" (the default) to keep it
 * to yourself. Opens a searchable list; the phone's own region is suggested near the top.
 */
export function CountryPicker({ value, onChange, label = 'Country' }: { value: string | null; onChange: (code: string | null) => void; label?: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const suggested = useMemo(() => phoneCountry(), []);
  const current = value ? COUNTRIES.find((c) => c.code === value) : null;

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(s) || c.code.toLowerCase() === s) : COUNTRIES;
    const top = !s && suggested ? COUNTRIES.filter((c) => c.code === suggested) : [];
    return [...(s ? [] : [NOOKS]), ...top.map((c) => ({ ...c, note: 'From your phone' })), ...list.filter((c) => !top.includes(c))];
  }, [q, suggested]);

  const pick = (code: string | null) => {
    onChange(code);
    setOpen(false);
    setQ('');
  };

  return (
    <View style={{ gap: 8 }}>
      <T variant="label">{label}</T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${current ? current.name : 'Nooks, not shown'}`}
        onPress={() => setOpen(true)}
        style={{
          flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 14,
          borderRadius: 14, borderWidth: 0.5, borderColor: colors.border2, backgroundColor: colors.card,
        }}
      >
        {current ? <Text style={{ fontSize: 20 }}>{flagOf(current.code)}</Text> : <OwlIcon size={28} />}
        <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 16, color: colors.text }}>
          {current ? current.name : 'Nooks'}
        </Text>
        {current ? null : <T variant="small" muted>Not shown</T>}
        <Icon name="chevronDown" size={18} color={colors.muted} />
      </Pressable>
      <T variant="small" muted>Shown as a flag on your profile. Pick Nooks to keep it to yourself.</T>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 10 }}>
            <T variant="title" style={{ flex: 1, fontSize: 22 }}>Country</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => setOpen(false)}>
              <Icon name="close" size={22} color={colors.text} />
            </Pressable>
          </View>
          <View style={{ marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 44, borderRadius: 12, backgroundColor: colors.card }}>
            <Icon name="search" size={16} color={colors.muted} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Search countries"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              accessibilityLabel="Search countries"
              style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.text }}
            />
          </View>
          <FlatList
            data={rows}
            keyExtractor={(c) => c.code ?? 'nooks'}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingVertical: 8 }}
            renderItem={({ item }) => {
              const selected = (item.code ?? null) === (value ?? null);
              const note = 'note' in item ? item.note : null;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => pick(item.code)}
                  style={({ pressed }) => ({
                    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 20,
                    backgroundColor: pressed ? colors.fill : 'transparent',
                  })}
                >
                  {item.code ? <Text style={{ fontSize: 22 }}>{flagOf(item.code)}</Text> : <OwlIcon size={30} />}
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: selected ? fonts.bodySemi : fonts.body, fontSize: 16, color: colors.text }}>{item.name}</Text>
                    {note ? <T variant="small" muted>{note}</T> : null}
                  </View>
                  {selected ? <Icon name="check" size={18} color={colors.accentText} /> : null}
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}
