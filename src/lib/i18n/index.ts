import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import et from './locales/et.json'
import ru from './locales/ru.json'

export const SUPPORTED_LANGUAGES = ['et', 'ru'] as const
export type Language = (typeof SUPPORTED_LANGUAGES)[number]

export const DEFAULT_LANGUAGE: Language = 'et'
const STORAGE_KEY = 'autohospidal.language'

export const resources = {
  et: { translation: et },
  ru: { translation: ru },
} as const

export function isLanguage(value: unknown): value is Language {
  return SUPPORTED_LANGUAGES.includes(value as Language)
}

function getInitialLanguage(): Language {
  const saved = localStorage.getItem(STORAGE_KEY)
  return isLanguage(saved) ? saved : DEFAULT_LANGUAGE
}

void i18n.use(initReactI18next).init({
  resources,
  lng: getInitialLanguage(),
  fallbackLng: DEFAULT_LANGUAGE,
  interpolation: { escapeValue: false }, // React already escapes output
})

// Remember the choice and keep <html lang> in sync (screen readers, spellcheck).
document.documentElement.lang = i18n.language
i18n.on('languageChanged', (lng) => {
  localStorage.setItem(STORAGE_KEY, lng)
  document.documentElement.lang = lng
})

export default i18n
