/** Languages people can pick. Common ones in India first, then the rest A–Z. */
export const LANGUAGES = [
  'English', 'Hindi', 'Bengali', 'Marathi', 'Telugu', 'Tamil', 'Gujarati', 'Urdu', 'Kannada', 'Odia',
  'Malayalam', 'Punjabi', 'Assamese', 'Konkani', 'Nepali', 'Sindhi', 'Kashmiri', 'Tulu', 'Sanskrit',
  'Arabic', 'Bahasa Indonesia', 'Bahasa Melayu', 'Burmese', 'Cantonese', 'Dutch', 'Filipino', 'French',
  'German', 'Greek', 'Hebrew', 'Italian', 'Japanese', 'Korean', 'Mandarin', 'Persian', 'Polish',
  'Portuguese', 'Russian', 'Sinhala', 'Spanish', 'Swahili', 'Swedish', 'Thai', 'Turkish', 'Ukrainian',
  'Vietnamese',
];

// Phone language codes for the languages above.
const CODE_TO_LANGUAGE: Record<string, string> = {
  en: 'English', hi: 'Hindi', bn: 'Bengali', mr: 'Marathi', te: 'Telugu', ta: 'Tamil', gu: 'Gujarati', ur: 'Urdu',
  kn: 'Kannada', or: 'Odia', ml: 'Malayalam', pa: 'Punjabi', as: 'Assamese', ne: 'Nepali', sa: 'Sanskrit',
  ar: 'Arabic', id: 'Bahasa Indonesia', ms: 'Bahasa Melayu', my: 'Burmese', nl: 'Dutch', fil: 'Filipino',
  tl: 'Filipino', fr: 'French', de: 'German', el: 'Greek', he: 'Hebrew', it: 'Italian', ja: 'Japanese',
  ko: 'Korean', zh: 'Mandarin', fa: 'Persian', pl: 'Polish', pt: 'Portuguese', ru: 'Russian', si: 'Sinhala',
  es: 'Spanish', sw: 'Swahili', sv: 'Swedish', th: 'Thai', tr: 'Turkish', uk: 'Ukrainian', vi: 'Vietnamese',
};

/** The phone's language as a starting pick at sign-up (English if we can't tell). People change it in Edit profile. */
export function deviceLanguages(): string[] {
  try {
    const code = new Intl.DateTimeFormat().resolvedOptions().locale.split('-')[0].toLowerCase();
    const lang = CODE_TO_LANGUAGE[code];
    if (lang) return [lang];
  } catch {
    // Fall through to English.
  }
  return ['English'];
}
