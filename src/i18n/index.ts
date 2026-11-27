import { Locale } from '../types/domain';
import { ar } from './ar';
import { en } from './en';

type DeepString<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepString<T[K]>;
};

export type TranslationBundle = DeepString<typeof en>;

export const TRANSLATIONS: Record<Locale, TranslationBundle> = {
  en,
  ar,
};

export function getTranslations(locale: Locale): TranslationBundle {
  return TRANSLATIONS[locale] ?? en;
}
