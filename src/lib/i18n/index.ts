import { TRANSLATION_DICTIONARY, type Locale, type TranslationKey } from './dictionary';

export { TRANSLATION_DICTIONARY };
export type { Locale, TranslationKey };

export const DEFAULT_LOCALE: Locale = 'ar';
export const LOCALE_COOKIE_NAME = 'ss_locale';

export function normalizeLocale(input?: string | null): Locale {
  return input === 'en' ? 'en' : 'ar';
}

export function getDirection(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

export function t(key: TranslationKey, locale: Locale = DEFAULT_LOCALE): string {
  const entry = TRANSLATION_DICTIONARY[key];
  return entry[locale] ?? entry.ar;
}

export function getTranslationReviewList() {
  return Object.entries(TRANSLATION_DICTIONARY).map(([key, entry]) => ({
    key,
    en: entry.en,
    ar: entry.ar,
    approved: entry.approved,
    category: entry.category,
    notes: 'notes' in entry ? entry.notes : undefined,
  }));
}
