import { ensureDbReady } from '../db/init';
import { TRANSLATION_DICTIONARY, type Locale, type TranslationKey } from './dictionary';

export interface TranslationOverride {
  ar?: string;
  en?: string;
  approved?: boolean;
  updatedAt?: string;
}

export type TranslationOverrideMap = Partial<Record<TranslationKey, TranslationOverride>>;

export async function getTranslationOverrides(): Promise<TranslationOverrideMap> {
  try {
    const db = await ensureDbReady();
    const res = await db.query<{ value: TranslationOverrideMap }>(
      `SELECT value FROM platform_settings WHERE key = 'translation_overrides' LIMIT 1`
    );
    return res.rows[0]?.value ?? {};
  } catch {
    return {};
  }
}

export async function getMergedTranslationList() {
  const overrides = await getTranslationOverrides();
  return (Object.keys(TRANSLATION_DICTIONARY) as TranslationKey[]).map((key) => {
    const base = TRANSLATION_DICTIONARY[key];
    const ov = overrides[key];
    return {
      key,
      en: ov?.en ?? base.en,
      ar: ov?.ar ?? base.ar,
      approved: ov?.approved ?? base.approved,
      category: base.category,
      notes: 'notes' in base ? base.notes : undefined,
      isOverridden: Boolean(ov),
    };
  });
}

export async function getResolvedDictionary(locale: Locale): Promise<Record<TranslationKey, string>> {
  const overrides = await getTranslationOverrides();
  const result = {} as Record<TranslationKey, string>;
  for (const key of Object.keys(TRANSLATION_DICTIONARY) as TranslationKey[]) {
    const base = TRANSLATION_DICTIONARY[key];
    const ov = overrides[key];
    result[key] = (locale === 'ar' ? ov?.ar : ov?.en) ?? base[locale] ?? base.ar;
  }
  return result;
}
