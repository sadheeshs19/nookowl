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
  /** Notification counts (tab badges and the like): Instagram-style red. */
  badge: string;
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
  /** Chat bubbles: plain white with black text (black with white text in dark mode), both sides. */
  bubbleMine: string;
  bubbleMineText: string;
  bubbleTheirs: string;
  bubbleText: string;
  /** Call buttons are yellow, with dark icons and text on them. */
  call: string;
  onCall: string;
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
  chatBg: '#EAE3D8',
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
  like: '#FF3040',
  badge: '#FF3040',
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
  bubbleMine: '#FFFFFF',
  bubbleMineText: '#000000',
  bubbleTheirs: '#FFFFFF',
  bubbleText: '#000000',
  call: '#FACC15',
  onCall: '#1C1917',
  shadow: '#5A3A1E',
  bar: '#1C1917',
  tabOn: '#FFB067',
  toggleOn: '#C2410C',
};

export const dark: ThemeColors = {
  bg: '#161412',
  card: '#201D1A',
  surface: '#2A2622',
  chatBg: '#2A2622',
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
  like: '#FF3040',
  badge: '#FF3040',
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
  bubbleMine: '#000000',
  bubbleMineText: '#FFFFFF',
  bubbleTheirs: '#000000',
  bubbleText: '#FFFFFF',
  call: '#FACC15',
  onCall: '#1C1917',
  shadow: 'transparent',
  bar: '#0E0C0B',
  tabOn: '#FFB067',
  toggleOn: '#C2410C',
};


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
