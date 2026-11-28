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
 * "Soft Nest": calm and easy on the eyes, with one warm honey accent.
 * - Light: a soft misty page with plain white cards and deep owl-navy ink.
 * - Dark: the same deep navy as the call screen's night sky, so the whole app feels like one night.
 * Every text colour keeps at least 4.5:1 contrast on its background (WCAG AA).
 */
export const light: ThemeColors = {
  bg: '#F5F6FA',
  card: '#FFFFFF',
  surface: '#ECEEF4',
  chatBg: '#F5F6FA',
  border: 'rgba(29,33,51,0.07)',
  border2: 'rgba(29,33,51,0.13)',
  dashed: '#A3A8BA',
  text: '#1D2133',
  muted: '#676C82',
  accent: '#F3B33D',
  // Honey is too faint as text on the light page, so accent text is a deep honey.
  accentText: '#95600A',
  onAccent: '#24180A',
  avatarBg: '#FCEFD2',
  avatarFg: '#7A4E08',
  online: '#2F9B68',
  like: '#E8475A',
  badge: '#E8475A',
  danger: '#D63A4C',
  chipOnBg: '#1D2133',
  chipOnFg: '#FFFFFF',
  noticeBg: '#FDF3DC',
  noticeFg: '#6B4506',
  warnBg: '#FDF0D6',
  warnFg: '#6B3F06',
  callBg: '#F5F6FA',
  callPanel: '#FFFFFF',
  overlay: 'rgba(17,20,39,0.42)',
  fill: 'rgba(29,33,51,0.06)',
  segmentOn: '#FFFFFF',
  toggleOff: '#DFE2EA',
  // Your messages in soft honey, theirs in white, so it's clear who said what.
  bubbleMine: '#FCE7B8',
  bubbleMineText: '#2A1C05',
  bubbleTheirs: '#FFFFFF',
  bubbleText: '#1D2133',
  call: '#F3B33D',
  onCall: '#24180A',
  shadow: '#1D2133',
  // The bars take the page colour, so the screen reads as one calm surface.
  bar: '#F5F6FA',
  tabOn: '#1D2133',
  toggleOn: '#E9A52C',
};

export const dark: ThemeColors = {
  bg: '#111427',
  card: '#1A1E35',
  surface: '#232843',
  chatBg: '#111427',
  border: 'rgba(236,238,247,0.07)',
  border2: 'rgba(236,238,247,0.14)',
  dashed: '#5D6383',
  text: '#ECEEF7',
  muted: '#9CA2BC',
  accent: '#F5BD4F',
  accentText: '#F5BD4F',
  onAccent: '#24180A',
  avatarBg: '#3A3220',
  avatarFg: '#F5D48C',
  online: '#5FCB93',
  like: '#FF6B7D',
  badge: '#E8475A',
  danger: '#FF6B7D',
  chipOnBg: '#ECEEF7',
  chipOnFg: '#111427',
  noticeBg: '#2A2A2C',
  noticeFg: '#F5D48C',
  warnBg: '#2F2A22',
  warnFg: '#F5D48C',
  callBg: '#111427',
  callPanel: '#1A1E35',
  overlay: 'rgba(0,0,0,0.6)',
  fill: 'rgba(236,238,247,0.07)',
  segmentOn: '#2C3254',
  toggleOff: '#2C3254',
  bubbleMine: '#4A3B1C',
  bubbleMineText: '#FDF1D6',
  bubbleTheirs: '#232843',
  bubbleText: '#ECEEF7',
  call: '#F5BD4F',
  onCall: '#24180A',
  shadow: 'transparent',
  bar: '#111427',
  tabOn: '#ECEEF7',
  toggleOn: '#E9A52C',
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
    shadowOpacity: c.shadow === 'transparent' ? 0 : 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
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
