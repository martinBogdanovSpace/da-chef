"use client";

import { createContext, useContext } from "react";
import { DEFAULT_LOCALE, dictionaries, type Locale } from "./dictionaries";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}

export function useT() {
  return dictionaries[useContext(LocaleContext)];
}
