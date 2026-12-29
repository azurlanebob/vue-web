import { computed, ref } from 'vue'
import {
  applyDocumentLocale,
  detectBrowserLocale,
  GOOGLE_GIS_LOCALE_MAP,
  LOGIN_MESSAGES,
  matchLocaleTag,
  type LoginMessages,
  type SupportedLocale,
} from '@/i18n/locales'
import { STORY_MESSAGES, type StoryMessages } from '@/i18n/storyMessages'
import { STORYBOOK_MESSAGES, type StorybookMessages } from '@/i18n/storybookMessages'
import { LOCALE_OPTIONS } from '@/i18n/gameTerms'

export const LOCALE_STORAGE_KEY = 'taleweaving_locale'
const LEGACY_LOCALE_STORAGE_KEY = 'storing_locale'

export function loadStoredLocale(): SupportedLocale | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(LOCALE_STORAGE_KEY)
    const matched = matchLocaleTag(raw)
    if (matched) return matched

    const legacyRaw = localStorage.getItem(LEGACY_LOCALE_STORAGE_KEY)
    const legacyMatched = matchLocaleTag(legacyRaw)
    if (legacyMatched) {
      localStorage.setItem(LOCALE_STORAGE_KEY, legacyMatched)
      localStorage.removeItem(LEGACY_LOCALE_STORAGE_KEY)
      return legacyMatched
    }
    return null
  } catch {
    return null
  }
}

export function saveStoredLocale(locale: SupportedLocale): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // ignore storage quota errors
  }
}

export function detectPreferredLocale(
  languages?: readonly string[] | string | null,
): SupportedLocale {
  if (languages === undefined) {
    const stored = loadStoredLocale()
    if (stored) return stored
  }
  return detectBrowserLocale(languages)
}

const activeLocale = ref<SupportedLocale>(detectPreferredLocale())

export function useLocale() {
  const locale = activeLocale
  const loginMessages = computed<LoginMessages>(() => LOGIN_MESSAGES[activeLocale.value])
  const storyMessages = computed<StoryMessages>(() => STORY_MESSAGES[activeLocale.value])
  const storybookMessages = computed<StorybookMessages>(() => STORYBOOK_MESSAGES[activeLocale.value])
  const googleLocale = computed<string>(() => GOOGLE_GIS_LOCALE_MAP[activeLocale.value])

  function setLocale(next: SupportedLocale, persist = true): void {
    activeLocale.value = next
    if (persist) {
      saveStoredLocale(next)
    }
    applyDocumentLocale(next, LOGIN_MESSAGES[next].pageTitle)
  }

  function syncDetectedLocale(languages?: readonly string[] | string | null): SupportedLocale {
    const detected = detectPreferredLocale(languages)
    setLocale(detected, false)
    return detected
  }

  return {
    locale,
    localeOptions: LOCALE_OPTIONS,
    loginMessages,
    storyMessages,
    storybookMessages,
    googleLocale,
    setLocale,
    syncDetectedLocale,
  }
}
