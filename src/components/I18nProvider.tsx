'use client';

import React, { createContext, useContext } from 'react';
import { t as staticT, type Locale, type TranslationKey } from '@/lib/i18n';

interface I18nContextValue {
  locale: Locale;
  dictionary: Partial<Record<TranslationKey, string>>;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'ar',
  dictionary: {},
});

export function I18nProvider({
  locale,
  dictionary,
  children,
}: {
  locale: Locale;
  dictionary: Record<TranslationKey, string>;
  children: React.ReactNode;
}) {
  return (
    <I18nContext.Provider value={{ locale, dictionary }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useT() {
  const { locale, dictionary } = useContext(I18nContext);
  return (key: TranslationKey): string => dictionary[key] ?? staticT(key, locale);
}
