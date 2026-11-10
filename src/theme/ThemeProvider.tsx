import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { light, paletteFor, THEMES, type ThemeColors, type ThemeName } from './colors';

export type ThemePreference = 'system' | 'light' | 'dark';
export type { ThemeName };

type ThemeContextValue = {
  colors: ThemeColors;
  isDark: boolean;
  /** Light, dark, or follow the phone. */
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
  /** Which colour theme: Paper, Library, Forest, Dusk or Graphite. */
  themeName: ThemeName;
  setThemeName: (t: ThemeName) => void;
};

const STORAGE_KEY = 'nooksowl.theme';
const PALETTE_KEY = 'nooksowl.palette';

const ThemeContext = createContext<ThemeContextValue>({
  colors: light,
  isDark: false,
  preference: 'system',
  setPreference: () => {},
  themeName: 'paper',
  setThemeName: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPref] = useState<ThemePreference>('system');
  const [themeName, setName] = useState<ThemeName>('paper');

  useEffect(() => {
    AsyncStorage.multiGet([STORAGE_KEY, PALETTE_KEY])
      .then(([[, mode], [, palette]]) => {
        if (mode === 'light' || mode === 'dark' || mode === 'system') setPref(mode);
        if (THEMES.some((t) => t.key === palette)) setName(palette as ThemeName);
      })
      .catch(() => {});
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const isDark = preference === 'system' ? system === 'dark' : preference === 'dark';
    return {
      colors: paletteFor(themeName, isDark),
      isDark,
      preference,
      setPreference: (p) => {
        setPref(p);
        AsyncStorage.setItem(STORAGE_KEY, p).catch(() => {});
      },
      themeName,
      setThemeName: (t) => {
        setName(t);
        AsyncStorage.setItem(PALETTE_KEY, t).catch(() => {});
      },
    };
  }, [preference, system, themeName]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
