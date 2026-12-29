export const SUPPORTED_LOCALES = [
  'en',
  'zh-CN',
  'zh-TW',
  'ja',
  'ko',
  'es',
  'pt-BR',
  'fr',
  'de',
  'ru',
  'id',
] as const

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]

export const DEFAULT_LOCALE: SupportedLocale = 'en'

export const GOOGLE_GIS_LOCALE_MAP: Record<SupportedLocale, string> = {
  en: 'en',
  'zh-CN': 'zh_CN',
  'zh-TW': 'zh_TW',
  ja: 'ja',
  ko: 'ko',
  es: 'es',
  'pt-BR': 'pt_BR',
  fr: 'fr',
  de: 'de',
  ru: 'ru',
  id: 'id',
}

export interface LoginMessages {
  pageTitle: string
  heroAlt: string
  realmSubtitle: string
  portalTitle: string
  portalSubtitle: string
  dividerLabel: string
  googleButtonAriaLabel: string
  loadingGateHint: string
  lockNotice: string
  missingClientIdError: string
  authFailedError: string
  sdkLoadError: string
}

export const LOGIN_MESSAGES: Record<SupportedLocale, LoginMessages> = {
  en: {
    pageTitle: 'Taleweaving — Medieval Sword & Magic Multi-NPC Adventure',
    heroAlt: 'Taleweaving',
    realmSubtitle: 'Realm of Swords & Magic',
    portalTitle: "Open the World's Door",
    portalSubtitle:
      'Choose a Star-Calendar era to begin. Among world figures with memories of their own and fellow travelers, write a legend that endures across the realm.',
    dividerLabel: "Traveler's Mark",
    googleButtonAriaLabel: 'Sign in to Taleweaving with Google',
    loadingGateHint: 'Awakening the astral portal…',
    lockNotice: "Present your traveler's mark to step into your own Star-Calendar chapter.",
    missingClientIdError:
      'The astral mark is not yet inscribed; the portal cannot be opened right now.',
    authFailedError: 'Traveler mark verification failed. Please present your mark again.',
    sdkLoadError: 'Unable to reach the astral portal. Please check your connection and refresh.',
  },
  'zh-CN': {
    pageTitle: 'Taleweaving — 中世纪剑与魔法多 NPC 冒险物语',
    heroAlt: 'Taleweaving',
    realmSubtitle: '剑与魔法之境',
    portalTitle: '推开世界之门',
    portalSubtitle: '择一星历年代启程，在各自拥有独立记忆的世界人物与旅人之间，以故事写下真正留存于大陆的传奇。',
    dividerLabel: '旅人印记',
    googleButtonAriaLabel: '使用 Google 账号进入 Taleweaving',
    loadingGateHint: '正在唤醒星界传送门…',
    lockNotice: '出示你的旅人印记，踏入属于你的星历篇章。',
    missingClientIdError: '星界印记尚未铭刻，暂时无法开启传送门。',
    authFailedError: '旅人印记验证未通过，请重新出示印记。',
    sdkLoadError: '无法连接星界传送门，请确认连线后刷新页面。',
  },
  'zh-TW': {
    pageTitle: 'Taleweaving — 中世紀劍與魔法多 NPC 冒險物語',
    heroAlt: 'Taleweaving',
    realmSubtitle: '劍與魔法之境',
    portalTitle: '推開世界之門',
    portalSubtitle: '擇一星歷年代啟程，在各自擁有獨立記憶的世界人物與旅人之間，以故事寫下真正留存於大陸的傳奇。',
    dividerLabel: '旅人印記',
    googleButtonAriaLabel: '使用 Google 帳號進入 Taleweaving',
    loadingGateHint: '正在喚醒星界傳送門…',
    lockNotice: '出示你的旅人印記，踏入屬於你的星歷篇章。',
    missingClientIdError: '星界印記尚未銘刻，暫時無法開啟傳送門。',
    authFailedError: '旅人印記驗證未通過，請重新出示印記。',
    sdkLoadError: '無法連接星界傳送門，請確認連線後重新整理頁面。',
  },
  ja: {
    pageTitle: 'Taleweaving — 剣と魔法のマルチNPC冒険譚',
    heroAlt: 'Taleweaving',
    realmSubtitle: '剣と魔法の境界',
    portalTitle: '世界の扉を開く',
    portalSubtitle:
      '星暦の時代を選び旅立とう。それぞれの記憶を持つ世界の住人や旅人たちと共に、大陸に刻まれる伝説を物語で紡ごう。',
    dividerLabel: '旅人の印',
    googleButtonAriaLabel: 'Googleアカウントで Taleweaving へ入る',
    loadingGateHint: '星界の転移門を呼び覚ましています…',
    lockNotice: '旅人の印を掲げ、あなた自身の星暦の章へ踏み出しましょう。',
    missingClientIdError: '星界の印が未登録のため、転移門を開けません。',
    authFailedError: '旅人の印の認証に失敗しました。もう一度ご提示ください。',
    sdkLoadError: '星界の転移門に接続できません。通信状況をご確認のうえ再読み込みしてください。',
  },
  ko: {
    pageTitle: 'Taleweaving — 중세 검과 마법 멀티 NPC 모험담',
    heroAlt: 'Taleweaving',
    realmSubtitle: '검과 마법의 세계',
    portalTitle: '세계의 문을 열다',
    portalSubtitle:
      '원하는 성력 시대를 선택해 여정을 시작하세요. 각자의 기억을 지닌 세계의 인물들과 여행자들 사이에서 대륙에 남을 전설을 써 내려가세요.',
    dividerLabel: '여행자의 인장',
    googleButtonAriaLabel: 'Google 계정으로 Taleweaving 입장',
    loadingGateHint: '성계 차원문을 깨우는 중…',
    lockNotice: '여행자의 인장을 제시하고 당신만의 성력 장으로 발을 들여보세요.',
    missingClientIdError: '성계 인장이 아직 새겨지지 않아 차원문을 열 수 없습니다.',
    authFailedError: '여행자 인장 인증에 실패했습니다. 다시 제시해 주세요.',
    sdkLoadError: '성계 차원문에 연결할 수 없습니다. 연결 상태를 확인한 뒤 새로고침해 주세요.',
  },
  es: {
    pageTitle: 'Taleweaving — Aventura Medieval de Espada y Magia con Múltiples PNJ',
    heroAlt: 'Taleweaving',
    realmSubtitle: 'Reino de Espadas y Magia',
    portalTitle: 'Abre la Puerta del Mundo',
    portalSubtitle:
      'Elige una era del Calendario Estelar para partir. Entre figuras del mundo con memoria propia y otros viajeros, escribe una leyenda que perdure en el continente.',
    dividerLabel: 'Sello del Viajero',
    googleButtonAriaLabel: 'Entrar a Taleweaving con Google',
    loadingGateHint: 'Despertando el portal astral…',
    lockNotice:
      'Muestra tu sello de viajero para adentrarte en tu propio capítulo del Calendario Estelar.',
    missingClientIdError:
      'El sello astral aún no ha sido grabado; no es posible abrir el portal.',
    authFailedError: 'La verificación del sello de viajero falló. Preséntalo nuevamente.',
    sdkLoadError: 'No se pudo alcanzar el portal astral. Verifica tu conexión y recarga la página.',
  },
  'pt-BR': {
    pageTitle: 'Taleweaving — Aventura Medieval de Espada e Magia com Múltiplos NPCs',
    heroAlt: 'Taleweaving',
    realmSubtitle: 'Reino de Espadas e Magia',
    portalTitle: 'Abra as Portas do Mundo',
    portalSubtitle:
      'Escolha uma era do Calendário Estelar para partir. Entre personagens com memórias próprias e outros viajantes, escreva uma lenda que permanecerá no continente.',
    dividerLabel: 'Marca do Viajante',
    googleButtonAriaLabel: 'Entrar em Taleweaving com Google',
    loadingGateHint: 'Despertando o portal astral…',
    lockNotice:
      'Apresente sua marca de viajante para entrar no seu próprio capítulo do Calendário Estelar.',
    missingClientIdError:
      'A marca astral ainda não foi gravada; o portal não pode ser aberto agora.',
    authFailedError: 'A verificação da marca de viajante falhou. Apresente-a novamente.',
    sdkLoadError: 'Não foi possível alcançar o portal astral. Verifique sua conexão e recarregue.',
  },
  fr: {
    pageTitle: 'Taleweaving — Aventure Médiévale d’Épées et de Magie Multi-PNJ',
    heroAlt: 'Taleweaving',
    realmSubtitle: "Royaume d'Épées et de Magie",
    portalTitle: 'Ouvrir la Porte du Monde',
    portalSubtitle:
      'Choisissez une ère du Calendrier Stellaire pour partir. Parmi des figures dotées de leurs propres souvenirs et d’autres voyageurs, écrivez une légende durable sur le continent.',
    dividerLabel: 'Marque du Voyageur',
    googleButtonAriaLabel: 'Entrer dans Taleweaving avec Google',
    loadingGateHint: 'Éveil du portail astral…',
    lockNotice:
      'Présentez votre marque de voyageur pour entrer dans votre propre chapitre du Calendrier Stellaire.',
    missingClientIdError:
      'La marque astrale n’est pas encore gravée ; le portail reste scellé.',
    authFailedError:
      'La vérification de la marque de voyageur a échoué. Veuillez la présenter à nouveau.',
    sdkLoadError: 'Impossible de joindre le portail astral. Vérifiez votre connexion et actualisez.',
  },
  de: {
    pageTitle: 'Taleweaving — Mittelalterliches Schwert-und-Magie-Abenteuer',
    heroAlt: 'Taleweaving',
    realmSubtitle: 'Reich von Schwert und Magie',
    portalTitle: 'Öffne das Tor der Welt',
    portalSubtitle:
      'Wähle eine Ära des Sternenkalenders für deinen Aufbruch. Schreibe zwischen Persönlichkeiten mit eigenem Gedächtnis und anderen Reisenden eine Legende, die das Reich überdauert.',
    dividerLabel: 'Zeichen des Reisenden',
    googleButtonAriaLabel: 'Mit Google Taleweaving betreten',
    loadingGateHint: 'Das Astralportal wird erweckt…',
    lockNotice:
      'Zeige dein Reisezeichen vor, um dein eigenes Kapitel im Sternenkalender zu beginnen.',
    missingClientIdError:
      'Das Astralzeichen ist noch nicht eingraviert; das Portal bleibt verschlossen.',
    authFailedError:
      'Die Prüfung des Reisezeichens ist fehlgeschlagen. Bitte zeige es erneut vor.',
    sdkLoadError:
      'Das Astralportal ist nicht erreichbar. Bitte prüfe deine Verbindung und lade die Seite neu.',
  },
  ru: {
    pageTitle: 'Taleweaving — Средневековое фэнтези-приключение с множеством НИП',
    heroAlt: 'Taleweaving',
    realmSubtitle: 'Царство Меча и Магии',
    portalTitle: 'Открой врата мира',
    portalSubtitle:
      'Выберите эпоху Звёздного календаря для начала пути. Среди жителей мира с собственной памятью и других путников впишите легенду, что останется на континенте.',
    dividerLabel: 'Знак путника',
    googleButtonAriaLabel: 'Войти в Taleweaving через Google',
    loadingGateHint: 'Пробуждение астральных врат…',
    lockNotice:
      'Предъявите свой знак путника, чтобы ступить на страницы Звёздного календаря.',
    missingClientIdError:
      'Астральный знак ещё не начертан; врата пока закрыты.',
    authFailedError: 'Проверка знака путника не пройдена. Предъявите его ещё раз.',
    sdkLoadError: 'Не удалось связаться с астральными вратами. Проверьте сеть и обновите страницу.',
  },
  id: {
    pageTitle: 'Taleweaving — Petualangan Pedang & Sihir Abad Pertengahan Multi-NPC',
    heroAlt: 'Taleweaving',
    realmSubtitle: 'Ranah Pedang & Sihir',
    portalTitle: 'Buka Gerbang Dunia',
    portalSubtitle:
      'Pilih era Kalender Bintang untuk memulai. Di antara tokoh dunia yang memiliki ingatan sendiri dan sesama pengelana, ukir legenda yang terus hidup di benua ini.',
    dividerLabel: 'Tanda Pengelana',
    googleButtonAriaLabel: 'Masuk ke Taleweaving dengan Google',
    loadingGateHint: 'Membangkitkan gerbang astral…',
    lockNotice:
      'Tunjukkan tanda pengelanamu untuk melangkah ke babak Kalender Bintang milikmu.',
    missingClientIdError:
      'Tanda astral belum terukir; gerbang belum dapat dibuka saat ini.',
    authFailedError: 'Verifikasi tanda pengelana gagal. Silakan tunjukkan kembali tanda Anda.',
    sdkLoadError: 'Tidak dapat terhubung ke gerbang astral. Periksa koneksi Anda lalu muat ulang.',
  },
}

const EXACT_LOWER_MAP = new Map<string, SupportedLocale>(
  SUPPORTED_LOCALES.map((loc) => [loc.toLowerCase(), loc]),
)

export function matchLocaleTag(rawTag: string | null | undefined): SupportedLocale | null {
  if (!rawTag) return null
  const normalized = rawTag.trim().toLowerCase().replace(/_/g, '-')
  if (!normalized) return null

  const exact = EXACT_LOWER_MAP.get(normalized)
  if (exact) return exact

  const parts = normalized.split('-')
  const base = parts[0]

  if (base === 'zh') {
    const hasTrad = parts.some((p) => p === 'hant' || p === 'tw' || p === 'hk' || p === 'mo')
    return hasTrad ? 'zh-TW' : 'zh-CN'
  }

  if (base === 'pt') {
    return 'pt-BR'
  }

  if (base === 'in') {
    return 'id'
  }

  const baseMatch = EXACT_LOWER_MAP.get(base)
  return baseMatch ?? null
}

export function detectBrowserLocale(
  languages?: readonly string[] | string | null,
): SupportedLocale {
  const candidates: string[] = []

  if (typeof languages === 'string') {
    candidates.push(languages)
  } else if (Array.isArray(languages)) {
    candidates.push(...languages)
  } else if (typeof navigator !== 'undefined') {
    if (Array.isArray(navigator.languages)) {
      candidates.push(...navigator.languages)
    }
    if (navigator.language) {
      candidates.push(navigator.language)
    }
  }

  for (const candidate of candidates) {
    const matched = matchLocaleTag(candidate)
    if (matched) return matched
  }

  return DEFAULT_LOCALE
}

export function applyDocumentLocale(locale: SupportedLocale, title?: string): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = locale
  if (title) {
    document.title = title
  }
}
