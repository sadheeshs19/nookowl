import { Pressable, Text, View } from 'react-native';
import { haptic } from '../lib/haptics';
import { fonts, THEMES } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

/**
 * A row of tiny previews of the app, one per theme (shown in light or dark to match
 * the current mode). Tap one to switch. All themes are free.
 */
export function ThemePicker() {
  const { colors, isDark, themeName, setThemeName } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Colour theme" style={{ flexDirection: 'row', gap: 8 }}>
      {THEMES.map((t) => {
        const p = isDark ? t.dark : t.light;
        const on = t.key === themeName;
        return (
          <Pressable
            key={t.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${t.label} theme`}
            onPress={() => {
              if (on) return;
              haptic.select();
              setThemeName(t.key);
            }}
            style={{ flex: 1, alignItems: 'center', gap: 6 }}
          >
            {/* A ring shows which theme is chosen */}
            <View style={{ alignSelf: 'stretch', aspectRatio: 0.62, borderRadius: 13, padding: 2, borderWidth: 2, borderColor: on ? colors.accentText : 'transparent' }}>
              <View style={{ flex: 1, borderRadius: 9, overflow: 'hidden', backgroundColor: p.bg, borderWidth: 0.5, borderColor: colors.border2 }}>
                <View style={{ height: '17%', backgroundColor: p.bar }} />
                <View style={{ flex: 1, padding: 4, gap: 3 }}>
                  <View style={{ height: 3, width: '70%', borderRadius: 2, backgroundColor: p.text, opacity: 0.8 }} />
                  <View style={{ flex: 1, borderRadius: 5, padding: 3, gap: 2, backgroundColor: p.card, borderWidth: 0.5, borderColor: p.border2 }}>
                    <View style={{ height: 2.5, width: '85%', borderRadius: 2, backgroundColor: p.muted, opacity: 0.55 }} />
                    <View style={{ height: 2.5, width: '60%', borderRadius: 2, backgroundColor: p.muted, opacity: 0.55 }} />
                    <View style={{ height: 2.5, width: '35%', borderRadius: 2, backgroundColor: p.accentText }} />
                    <View style={{ marginTop: 'auto', height: 7, borderRadius: 4, backgroundColor: p.accent }} />
                  </View>
                </View>
                <View style={{ height: 8, marginHorizontal: 5, marginBottom: 4, borderRadius: 4, backgroundColor: p.bar, justifyContent: 'center', paddingLeft: 4 }}>
                  <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: p.tabOn }} />
                </View>
              </View>
            </View>
            <Text style={{ fontFamily: on ? fonts.bodySemi : fonts.body, fontSize: 12, color: on ? colors.text : colors.muted }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
