import { computed, ref } from 'vue'
import {
  applyDocumentLocale,
  detectBrowserLocale,
  GOOGLE_GIS_LOCALE_MAP,
  LOGIN_MESSAGES,
  type LoginMessages,
  type SupportedLocale,
} from '@/i18n/locales'

const activeLocale = ref<SupportedLocale>(detectBrowserLocale())

export function useLocale() {
  const locale = activeLocale
  const loginMessages = computed<LoginMessages>(() => LOGIN_MESSAGES[activeLocale.value])
  const googleLocale = computed<string>(() => GOOGLE_GIS_LOCALE_MAP[activeLocale.value])

  function setLocale(next: SupportedLocale): void {
    activeLocale.value = next
    applyDocumentLocale(next, LOGIN_MESSAGES[next].pageTitle)
  }

  function syncDetectedLocale(languages?: readonly string[] | string | null): SupportedLocale {
    const detected = detectBrowserLocale(languages)
    setLocale(detected)
    return detected
  }

  return {
    locale,
    loginMessages,
    googleLocale,
    setLocale,
    syncDetectedLocale,
  }
}
