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
  guildTitle: string
  guildSubtitle: string
  featurePillsLabel: string
  featurePills: readonly [string, string, string]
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
    pageTitle: 'Storing — Medieval Sword & Magic Multi-NPC Adventure',
    heroAlt: 'STORING',
    realmSubtitle: 'Realm of Swords & Magic',
    guildTitle: "Adventurers' Guild",
    guildSubtitle:
      'Step into the harbor tavern and fantasy continent, and weave your undying chronicle through stories.',
    featurePillsLabel: 'Realm Features',
    featurePills: [
      '📜 Undying Story Ledger',
      '🧭 Independent NPC Memory',
      '🕰️ Star-Calendar Tavern',
    ],
    dividerLabel: 'Guild Seal Verification',
    googleButtonAriaLabel: "Sign in to the Adventurers' Guild with Google",
    loadingGateHint: 'Awakening the astral portal…',
    lockNotice: 'Only travelers bearing an Adventurer Pass may open the guild doors.',
    missingClientIdError:
      'The guild astral seal is not yet inscribed; the portal cannot be opened right now.',
    authFailedError: 'Guild seal verification failed. Please present your pass again.',
    sdkLoadError: 'Unable to reach the astral portal. Please check your connection and refresh.',
  },
  'zh-CN': {
    pageTitle: 'Storing — 中世纪剑与魔法多 NPC 冒险物语',
    heroAlt: 'STORING',
    realmSubtitle: '剑与魔法之境',
    guildTitle: '冒险者公会',
    guildSubtitle: '踏入港边酒馆与奇幻大陆，以故事谱写你的不灭冒险篇章。',
    featurePillsLabel: '世界特色',
    featurePills: ['📜 不灭故事履历', '🧭 NPC 独立认知', '🕰️ 星历动态酒馆'],
    dividerLabel: '公会纹章验证',
    googleButtonAriaLabel: '使用 Google 账号登录冒险者公会',
    loadingGateHint: '正在唤醒星界传送门…',
    lockNotice: '仅限持有冒险者通行证之旅人方可推开公会大门。',
    missingClientIdError: '公会星界印记尚未铭刻，暂时无法开启传送门。',
    authFailedError: '公会纹章验证未通过，请重新出示通行证。',
    sdkLoadError: '无法连接星界传送门，请确认连线后刷新页面。',
  },
  'zh-TW': {
    pageTitle: 'Storing — 中世紀劍與魔法多 NPC 冒險物語',
    heroAlt: 'STORING',
    realmSubtitle: '劍與魔法之境',
    guildTitle: '冒險者公會',
    guildSubtitle: '踏入港邊酒館與奇幻大陸，以故事譜寫你的不滅冒險篇章。',
    featurePillsLabel: '世界特色',
    featurePills: ['📜 不滅故事履歷', '🧭 NPC 獨立認知', '🕰️ 星歷動態酒館'],
    dividerLabel: '公會紋章驗證',
    googleButtonAriaLabel: '使用 Google 帳號登入冒險者公會',
    loadingGateHint: '正在喚醒星界傳送門…',
    lockNotice: '僅限持有冒險者通行證之旅人方可推開公會大門。',
    missingClientIdError: '公會星界印記尚未銘刻，暫時無法開啟傳送門。',
    authFailedError: '公會紋章驗證未通過，請重新出示通行證。',
    sdkLoadError: '無法連接星界傳送門，請確認連線後重新整理頁面。',
  },
  ja: {
    pageTitle: 'Storing — 剣と魔法のマルチNPC冒険譚',
    heroAlt: 'STORING',
    realmSubtitle: '剣と魔法の境界',
    guildTitle: '冒険者ギルド',
    guildSubtitle: '港の酒場と幻想の大陸へ足を踏み入れ、物語で不滅の冒険譚を紡ごう。',
    featurePillsLabel: '世界の特色',
    featurePills: ['📜 不滅の物語履歴', '🧭 NPCの独立認知', '🕰️ 星暦の動的酒場'],
    dividerLabel: 'ギルド紋章認証',
    googleButtonAriaLabel: 'Googleアカウントで冒険者ギルドに入場',
    loadingGateHint: '星界の転移門を呼び覚ましています…',
    lockNotice: '冒険者通行証を持つ旅人のみがギルドの扉を開けられます。',
    missingClientIdError: 'ギルドの星界印章が未登録のため、転移門を開けません。',
    authFailedError: 'ギルド紋章の認証に失敗しました。通行証をもう一度ご提示ください。',
    sdkLoadError: '星界の転移門に接続できません。通信状況をご確認のうえ再読み込みしてください。',
  },
  ko: {
    pageTitle: 'Storing — 중세 검과 마법 멀티 NPC 모험담',
    heroAlt: 'STORING',
    realmSubtitle: '검과 마법의 세계',
    guildTitle: '모험가 길드',
    guildSubtitle:
      '항구 선술집과 판타지 대륙에 발을 들여, 이야기로 당신만의 불멸의 모험담을 써 내려가세요.',
    featurePillsLabel: '세계의 특징',
    featurePills: ['📜 불멸의 이야기 기록', '🧭 NPC 독립 인지', '🕰️ 성력의 역동적 선술집'],
    dividerLabel: '길드 문장 인증',
    googleButtonAriaLabel: 'Google 계정으로 모험가 길드 입장',
    loadingGateHint: '성계 차원문을 깨우는 중…',
    lockNotice: '모험가 통행증을 지닌 여행자만이 길드 문을 열 수 있습니다.',
    missingClientIdError: '길드 성계 인장이 아직 새겨지지 않아 차원문을 열 수 없습니다.',
    authFailedError: '길드 문장 인증에 실패했습니다. 통행증을 다시 제시해 주세요.',
    sdkLoadError: '성계 차원문에 연결할 수 없습니다. 연결 상태를 확인한 뒤 새로고침해 주세요.',
  },
  es: {
    pageTitle: 'Storing — Aventura Medieval de Espada y Magia con Múltiples PNJ',
    heroAlt: 'STORING',
    realmSubtitle: 'Reino de Espadas y Magia',
    guildTitle: 'Gremio de Aventureros',
    guildSubtitle:
      'Adéntrate en la taberna del puerto y el continente fantástico, y escribe con historias tu crónica inmortal.',
    featurePillsLabel: 'Rasgos del Reino',
    featurePills: [
      '📜 Crónica Inmortal',
      '🧭 Memoria Propia de PNJ',
      '🕰️ Taberna del Calendario Estelar',
    ],
    dividerLabel: 'Verificación del Sello del Gremio',
    googleButtonAriaLabel: 'Entrar al Gremio de Aventureros con Google',
    loadingGateHint: 'Despertando el portal astral…',
    lockNotice: 'Solo los viajeros con Salvoconducto de Aventurero pueden abrir las puertas del gremio.',
    missingClientIdError:
      'El sello astral del gremio aún no ha sido grabado; no es posible abrir el portal.',
    authFailedError: 'La verificación del sello falló. Presenta tu salvoconducto nuevamente.',
    sdkLoadError: 'No se pudo alcanzar el portal astral. Verifica tu conexión y recarga la página.',
  },
  'pt-BR': {
    pageTitle: 'Storing — Aventura Medieval de Espada e Magia com Múltiplos NPCs',
    heroAlt: 'STORING',
    realmSubtitle: 'Reino de Espadas e Magia',
    guildTitle: 'Guilda dos Aventureiros',
    guildSubtitle:
      'Entre na taverna do porto e no continente fantástico, e escreva com histórias a sua crônica imortal.',
    featurePillsLabel: 'Destaques do Reino',
    featurePills: [
      '📜 Crônica Imortal',
      '🧭 Memória Própria de NPCs',
      '🕰️ Taverna do Calendário Estelar',
    ],
    dividerLabel: 'Verificação do Selo da Guilda',
    googleButtonAriaLabel: 'Entrar na Guilda dos Aventureiros com Google',
    loadingGateHint: 'Despertando o portal astral…',
    lockNotice: 'Apenas viajantes com Passe de Aventureiro podem abrir os portões da guilda.',
    missingClientIdError:
      'O selo astral da guilda ainda não foi gravado; o portal não pode ser aberto agora.',
    authFailedError: 'A verificação do selo da guilda falhou. Apresente seu passe novamente.',
    sdkLoadError: 'Não foi possível alcançar o portal astral. Verifique sua conexão e recarregue.',
  },
  fr: {
    pageTitle: 'Storing — Aventure Médiévale d’Épées et de Magie Multi-PNJ',
    heroAlt: 'STORING',
    realmSubtitle: "Royaume d'Épées et de Magie",
    guildTitle: 'Guilde des Aventuriers',
    guildSubtitle:
      'Entrez dans la taverne du port et sur le continent fantastique, et tissez par vos récits une chronique impérissable.',
    featurePillsLabel: 'Traits du Royaume',
    featurePills: [
      '📜 Chronique Impérissable',
      '🧭 Mémoire Propre des PNJ',
      '🕰️ Taverne du Calendrier Stellaire',
    ],
    dividerLabel: 'Vérification du Sceau de la Guilde',
    googleButtonAriaLabel: 'Rejoindre la Guilde des Aventuriers avec Google',
    loadingGateHint: 'Éveil du portail astral…',
    lockNotice: 'Seuls les voyageurs munis d’un Laissez-passer d’Aventurier peuvent franchir la porte.',
    missingClientIdError:
      'Le sceau astral de la guilde n’est pas encore gravé ; le portail reste scellé.',
    authFailedError: 'La vérification du sceau a échoué. Veuillez présenter votre laissez-passer.',
    sdkLoadError: 'Impossible de joindre le portail astral. Vérifiez votre connexion et actualisez.',
  },
  de: {
    pageTitle: 'Storing — Mittelalterliches Schwert-und-Magie-Abenteuer',
    heroAlt: 'STORING',
    realmSubtitle: 'Reich von Schwert und Magie',
    guildTitle: 'Abenteurergilde',
    guildSubtitle:
      'Betritt die Hafentaverne und den Fantasiekontinent und schreibe mit Geschichten deine unvergängliche Chronik.',
    featurePillsLabel: 'Merkmale des Reichs',
    featurePills: [
      '📜 Unvergängliche Chronik',
      '🧭 Eigenes NSC-Gedächtnis',
      '🕰️ Sternenkalender-Taverne',
    ],
    dividerLabel: 'Prüfung des Gildensiegels',
    googleButtonAriaLabel: 'Mit Google der Abenteurergilde beitreten',
    loadingGateHint: 'Das Astralportal wird erweckt…',
    lockNotice: 'Nur Reisende mit einem Abenteurerpass dürfen die Tore der Gilde öffnen.',
    missingClientIdError:
      'Das Astralsiegel der Gilde ist noch nicht eingraviert; das Portal bleibt verschlossen.',
    authFailedError: 'Die Siegelprüfung ist fehlgeschlagen. Bitte zeige deinen Pass erneut vor.',
    sdkLoadError:
      'Das Astralportal ist nicht erreichbar. Bitte prüfe deine Verbindung und lade die Seite neu.',
  },
  ru: {
    pageTitle: 'Storing — Средневековое фэнтези-приключение с множеством НИП',
    heroAlt: 'STORING',
    realmSubtitle: 'Царство Меча и Магии',
    guildTitle: 'Гильдия искателей приключений',
    guildSubtitle:
      'Войдите в портовую таверну и фэнтезийный континент, чтобы вплести в историю свою бессмертную летопись.',
    featurePillsLabel: 'Особенности мира',
    featurePills: [
      '📜 Бессмертная летопись',
      '🧭 Личная память НИП',
      '🕰️ Таверна Звёздного календаря',
    ],
    dividerLabel: 'Проверка печати гильдии',
    googleButtonAriaLabel: 'Войти в Гильдию искателей приключений через Google',
    loadingGateHint: 'Пробуждение астрального врат…',
    lockNotice: 'Лишь путники с пропуском искателя приключений могут открыть врата гильдии.',
    missingClientIdError: 'Астральная печать гильдии ещё не начертана; врата пока закрыты.',
    authFailedError: 'Проверка печати гильдии не пройдена. Предъявите пропуск ещё раз.',
    sdkLoadError: 'Не удалось связаться с астральными вратами. Проверьте сеть и обновите страницу.',
  },
  id: {
    pageTitle: 'Storing — Petualangan Pedang & Sihir Abad Pertengahan Multi-NPC',
    heroAlt: 'STORING',
    realmSubtitle: 'Ranah Pedang & Sihir',
    guildTitle: 'Serikat Petualang',
    guildSubtitle:
      'Melangkahlah ke kedai pelabuhan dan benua fantasi, lalu ukir kisah petualangan abadimu lewat cerita.',
    featurePillsLabel: 'Ciri Dunia',
    featurePills: [
      '📜 Catatan Kisah Abadi',
      '🧭 Ingatan Mandiri NPC',
      '🕰️ Kedai Kalender Bintang',
    ],
    dividerLabel: 'Verifikasi Segel Serikat',
    googleButtonAriaLabel: 'Masuk ke Serikat Petualang dengan Google',
    loadingGateHint: 'Membangkitkan gerbang astral…',
    lockNotice: 'Hanya pengelana dengan Izin Petualang yang dapat membuka gerbang serikat.',
    missingClientIdError: 'Segel astral serikat belum terukir; gerbang belum dapat dibuka saat ini.',
    authFailedError: 'Verifikasi segel serikat gagal. Silakan tunjukkan izin Anda kembali.',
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
