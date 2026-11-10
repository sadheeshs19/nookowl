export type ThemeColors = {
  bg: string;
  card: string;
  surface: string;
  chatBg: string;
  border: string;
  border2: string;
  dashed: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  onAccent: string;
  avatarBg: string;
  avatarFg: string;
  online: string;
  like: string;
  danger: string;
  chipOnBg: string;
  chipOnFg: string;
  noticeBg: string;
  noticeFg: string;
  warnBg: string;
  warnFg: string;
  callBg: string;
  callPanel: string;
  overlay: string;
  /** Soft grey fill for inputs, chips, secondary buttons and segmented controls. */
  fill: string;
  /** The selected segment in a segmented control. */
  segmentOn: string;
  /** Switch track when off. */
  toggleOff: string;
  /** Background of my own chat bubbles (a calmer orange in dark mode). */
  bubbleMine: string;
  /** Soft shadow under cards in light mode ('transparent' in dark mode, where a hairline edge does the job). */
  shadow: string;
  /** Solid colour of the logo bar and the floating tab island (always deep, so white sits on it). */
  bar: string;
  /** The selected tab on the island. */
  tabOn: string;
  /** Switch track when on. */
  toggleOn: string;
};

/*
 * Built for long, comfortable use:
 * - Light ("paper"): a warm ivory page with soft-white cards and warm near-black ink,
 *   instead of cold grey and pure white, so there's less glare.
 * - Dark ("lamplight"): warm charcoal with warm off-white text, instead of pure black
 *   and pure white, so text doesn't glow or smear at night.
 * Every text colour keeps at least 5:1 contrast on its background (WCAG AA is 4.5:1).
 */
export const light: ThemeColors = {
  bg: '#F6F2EC',
  card: '#FFFDF9',
  surface: '#F0EBE3',
  chatBg: '#F6F2EC',
  border: 'rgba(70,50,30,0.10)',
  border2: 'rgba(70,50,30,0.17)',
  dashed: '#A3998D',
  text: '#231E1A',
  muted: '#6A6159',
  accent: '#C2410C',
  accentText: '#B53D0B',
  onAccent: '#FFFFFF',
  avatarBg: '#F7E3D4',
  avatarFg: '#9A3412',
  online: '#15803D',
  like: '#DC2626',
  danger: '#DC2626',
  chipOnBg: '#231E1A',
  chipOnFg: '#FFFDF9',
  noticeBg: '#FAEEE3',
  noticeFg: '#7C2D12',
  warnBg: '#FBF0D3',
  warnFg: '#78350F',
  callBg: '#F6F2EC',
  callPanel: '#FFFDF9',
  overlay: 'rgba(30,20,10,0.42)',
  fill: 'rgba(110,88,64,0.10)',
  segmentOn: '#FFFDF9',
  toggleOff: '#E6E0D7',
  bubbleMine: '#C2410C',
  shadow: '#5A3A1E',
  bar: '#1C1917',
  tabOn: '#FFB067',
  toggleOn: '#C2410C',
};

export const dark: ThemeColors = {
  bg: '#161412',
  card: '#201D1A',
  surface: '#2A2622',
  chatBg: '#12100F',
  border: 'rgba(255,235,210,0.08)',
  border2: 'rgba(255,235,210,0.15)',
  dashed: '#6E655C',
  text: '#ECE5DC',
  muted: '#A69C91',
  accent: '#C2410C',
  accentText: '#F0965A',
  onAccent: '#FFFFFF',
  avatarBg: '#3A2A20',
  avatarFg: '#F5BE96',
  online: '#5BC98A',
  like: '#F27C7C',
  danger: '#EF5B5B',
  chipOnBg: '#ECE5DC',
  chipOnFg: '#201D1A',
  noticeBg: '#2E231C',
  noticeFg: '#F5BE96',
  warnBg: '#33291A',
  warnFg: '#F1D48A',
  callBg: '#161412',
  callPanel: '#201D1A',
  overlay: 'rgba(0,0,0,0.6)',
  fill: 'rgba(255,235,210,0.08)',
  segmentOn: '#3A3531',
  toggleOff: '#3A3531',
  bubbleMine: '#A8441A',
  shadow: 'transparent',
  bar: '#0E0C0B',
  tabOn: '#FFB067',
  toggleOn: '#C2410C',
};

/* ---------- More themes (all free). Each has a light and a dark version. ---------- */

/** Parchment pages, deep ink-teal and brass: an owl's library at night. */
const libraryLight: ThemeColors = {
  ...light,
  bg: '#F3EFE5', card: '#FFFDF6', surface: '#EAE4D6', chatBg: '#F3EFE5',
  border: 'rgba(40,40,30,0.10)', border2: 'rgba(40,40,30,0.17)', dashed: '#9C9786',
  text: '#1A232E', muted: '#5D6470', accent: '#1E5363', accentText: '#1E5868',
  avatarBg: '#DCE9EC', avatarFg: '#1E5363', chipOnBg: '#1A232E', chipOnFg: '#FFFDF6',
  noticeBg: '#E3EEF0', noticeFg: '#163F4B', callBg: '#F3EFE5', callPanel: '#FFFDF6',
  fill: 'rgba(60,55,40,0.09)', segmentOn: '#FFFDF6', toggleOff: '#E2DDD0',
  bubbleMine: '#1E5363', shadow: '#2A2A1E', bar: '#173540', tabOn: '#E9C46A', toggleOn: '#1E5363',
};
const libraryDark: ThemeColors = {
  ...dark,
  bg: '#0F161A', card: '#162127', surface: '#1E2C33', chatBg: '#0C1215',
  border: 'rgba(210,235,240,0.08)', border2: 'rgba(210,235,240,0.15)', dashed: '#5E6E75',
  text: '#E5ECEE', muted: '#92A3AA', accent: '#23687B', accentText: '#E2BC5E',
  avatarBg: '#1E3640', avatarFg: '#9FD3E0', chipOnBg: '#E5ECEE', chipOnFg: '#162127',
  noticeBg: '#16282E', noticeFg: '#A9D8E3', callBg: '#0F161A', callPanel: '#162127',
  fill: 'rgba(210,235,240,0.08)', segmentOn: '#2C3D45', toggleOff: '#2C3D45',
  bubbleMine: '#1F5A6B', shadow: 'transparent', bar: '#09141A', tabOn: '#E9C46A', toggleOn: '#23687B',
};

/** Soft sage, deep green and amber: the calmest for the eyes. */
const forestLight: ThemeColors = {
  ...light,
  bg: '#EEF2EC', card: '#FBFDF9', surface: '#E4EAE1', chatBg: '#EEF2EC',
  border: 'rgba(30,60,40,0.10)', border2: 'rgba(30,60,40,0.17)', dashed: '#93A196',
  text: '#1B241F', muted: '#56645B', accent: '#2E6B4E', accentText: '#2A6248',
  avatarBg: '#DDEBDF', avatarFg: '#22553C', chipOnBg: '#1B241F', chipOnFg: '#FBFDF9',
  noticeBg: '#E2EEE4', noticeFg: '#1E4A34', callBg: '#EEF2EC', callPanel: '#FBFDF9',
  fill: 'rgba(40,80,55,0.09)', segmentOn: '#FBFDF9', toggleOff: '#DCE3D9',
  bubbleMine: '#2E6B4E', shadow: '#1E3A2A', bar: '#1F3D2F', tabOn: '#F2C063', toggleOn: '#2E6B4E',
};
const forestDark: ThemeColors = {
  ...dark,
  bg: '#111713', card: '#19211C', surface: '#222D26', chatBg: '#0D120F',
  border: 'rgba(200,235,210,0.08)', border2: 'rgba(200,235,210,0.15)', dashed: '#5F6E64',
  text: '#E2EAE4', muted: '#94A59A', accent: '#2F7352', accentText: '#7FCBA2',
  avatarBg: '#22382B', avatarFg: '#9FD9B8', chipOnBg: '#E2EAE4', chipOnFg: '#19211C',
  noticeBg: '#17261D', noticeFg: '#A8DDBF', callBg: '#111713', callPanel: '#19211C',
  fill: 'rgba(200,235,210,0.08)', segmentOn: '#2C3A31', toggleOff: '#2C3A31',
  bubbleMine: '#2A6447', shadow: 'transparent', bar: '#0B1510', tabOn: '#F2C063', toggleOn: '#2F7352',
};

/** Soft lavender, violet and peach: friendly evening colours. */
const duskLight: ThemeColors = {
  ...light,
  bg: '#F3F1F8', card: '#FDFCFF', surface: '#EAE6F3', chatBg: '#F3F1F8',
  border: 'rgba(50,30,90,0.10)', border2: 'rgba(50,30,90,0.17)', dashed: '#9C95AE',
  text: '#211C2E', muted: '#625B76', accent: '#6847C0', accentText: '#5B3EAA',
  avatarBg: '#E8E0FA', avatarFg: '#4E3596', chipOnBg: '#211C2E', chipOnFg: '#FDFCFF',
  noticeBg: '#ECE6FA', noticeFg: '#432C85', callBg: '#F3F1F8', callPanel: '#FDFCFF',
  fill: 'rgba(80,60,140,0.09)', segmentOn: '#FDFCFF', toggleOff: '#E2DEEB',
  bubbleMine: '#6847C0', shadow: '#2E2250', bar: '#2D2250', tabOn: '#FFB49A', toggleOn: '#6847C0',
};
const duskDark: ThemeColors = {
  ...dark,
  bg: '#14111E', card: '#1D1929', surface: '#272236', chatBg: '#100D18',
  border: 'rgba(220,210,255,0.08)', border2: 'rgba(220,210,255,0.15)', dashed: '#686180',
  text: '#EAE6F4', muted: '#A39CB8', accent: '#7352CC', accentText: '#B8A2FF',
  avatarBg: '#2F2648', avatarFg: '#CBB9FF', chipOnBg: '#EAE6F4', chipOnFg: '#1D1929',
  noticeBg: '#241D38', noticeFg: '#CDBDFF', callBg: '#14111E', callPanel: '#1D1929',
  fill: 'rgba(220,210,255,0.08)', segmentOn: '#342D48', toggleOff: '#342D48',
  bubbleMine: '#5E45B0', shadow: 'transparent', bar: '#0F0B1A', tabOn: '#FFB49A', toggleOn: '#7352CC',
};

/** Plain greys with black-and-white buttons and orange tags: clean and minimal. */
const graphiteLight: ThemeColors = {
  ...light,
  bg: '#F4F4F5', card: '#FFFFFF', surface: '#ECECEE', chatBg: '#F4F4F5',
  border: 'rgba(0,0,0,0.08)', border2: 'rgba(0,0,0,0.14)', dashed: '#A1A1AA',
  text: '#18181B', muted: '#5F5F67', accent: '#18181B', accentText: '#B53D0B',
  avatarBg: '#E7E7EA', avatarFg: '#3F3F46', chipOnBg: '#18181B', chipOnFg: '#FFFFFF',
  noticeBg: '#EDEDEF', noticeFg: '#27272A', callBg: '#F4F4F5', callPanel: '#FFFFFF',
  fill: 'rgba(0,0,0,0.05)', segmentOn: '#FFFFFF', toggleOff: '#E4E4E7',
  bubbleMine: '#18181B', shadow: '#000000', bar: '#18181B', tabOn: '#FFFFFF', toggleOn: '#C2410C',
};
const graphiteDark: ThemeColors = {
  ...dark,
  bg: '#0F0F10', card: '#19191B', surface: '#232326', chatBg: '#0B0B0C',
  border: 'rgba(255,255,255,0.07)', border2: 'rgba(255,255,255,0.13)', dashed: '#5A5A62',
  text: '#ECECEE', muted: '#A0A0A8', accent: '#E4E4E7', accentText: '#F0965A', onAccent: '#18181B',
  avatarBg: '#2A2A2E', avatarFg: '#D4D4D8', chipOnBg: '#ECECEE', chipOnFg: '#19191B',
  noticeBg: '#1F1F22', noticeFg: '#E4E4E7', callBg: '#0F0F10', callPanel: '#19191B',
  fill: 'rgba(255,255,255,0.07)', segmentOn: '#323236', toggleOff: '#323236',
  bubbleMine: '#E4E4E7', shadow: 'transparent', bar: '#09090B', tabOn: '#FFFFFF', toggleOn: '#C2410C',
};

export type ThemeName = 'paper' | 'library' | 'forest' | 'dusk' | 'graphite';

/** Every theme, in the order shown in Settings. All free. */
export const THEMES: { key: ThemeName; label: string; light: ThemeColors; dark: ThemeColors }[] = [
  { key: 'paper', label: 'Paper', light, dark },
  { key: 'library', label: 'Library', light: libraryLight, dark: libraryDark },
  { key: 'forest', label: 'Forest', light: forestLight, dark: forestDark },
  { key: 'dusk', label: 'Dusk', light: duskLight, dark: duskDark },
  { key: 'graphite', label: 'Graphite', light: graphiteLight, dark: graphiteDark },
];

export function paletteFor(name: ThemeName, isDark: boolean): ThemeColors {
  const t = THEMES.find((x) => x.key === name) ?? THEMES[0];
  return isDark ? t.dark : t.light;
}

/** '#RRGGBB' + opacity → 'rgba(r,g,b,a)'. */
export function withAlpha(hex: string, alpha: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/**
 * The soft edge every card gets: a hairline border, plus a faint warm shadow in light mode.
 * Cards stay low-contrast against the page (less glare) but still read clearly as cards.
 */
export function cardEdge(c: ThemeColors) {
  return {
    borderWidth: 0.5,
    borderColor: c.border,
    shadowColor: c.shadow,
    shadowOpacity: c.shadow === 'transparent' ? 0 : 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
  };
}

export const fonts = {
  display: 'BricolageGrotesque_700Bold',
  displaySemi: 'BricolageGrotesque_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
};
