import type { SupportedLocale } from './locales'

export interface GuideMessages {
  buttonLabel: string
  buttonAriaLabel: string
  menuTitle: string
  tavernGuideTitle: string
  tavernGuideDesc: string
  handbookTitle: string
  handbookDesc: string
  dismissReminder: string
}

export const TAVERN_GUIDE_URL =
  'https://notebook.google.com/notebook/727900b8-5efa-4ec7-a016-a0a97619ac06'

export const PLAYER_HANDBOOK_URL = 'https://docs.azurlane.uk/player-guide/'

export const GUIDE_MESSAGES: Record<SupportedLocale, GuideMessages> = {
  en: {
    buttonLabel: 'Guide',
    buttonAriaLabel: "Open Adventurer's Guide menu",
    menuTitle: "Adventurer's Guide",
    tavernGuideTitle: 'Tavern Wayfinder',
    tavernGuideDesc: 'Ask gameplay questions, explore mind maps & audio guides',
    handbookTitle: "Traveler's Handbook",
    handbookDesc: 'Read illustrated chapters & real-play writing examples',
    dismissReminder: "Don't remind me again (turn off glow highlight)",
  },
  'zh-CN': {
    buttonLabel: '冒险指南',
    buttonAriaLabel: '展开冒险指南菜单',
    menuTitle: '冒险者指南',
    tavernGuideTitle: '酒馆引路人',
    tavernGuideDesc: '随时提问玩法、查看心智图与语音导览',
    handbookTitle: '线上冒险手册',
    handbookDesc: '阅读 8 章白话规则与实战书写范例',
    dismissReminder: '不再提醒（关闭闪烁光晕提示）',
  },
  'zh-TW': {
    buttonLabel: '冒險指南',
    buttonAriaLabel: '展開冒險指南選單',
    menuTitle: '冒險者指南',
    tavernGuideTitle: '酒館引路人',
    tavernGuideDesc: '隨時提問玩法、查看心智圖與語音導覽',
    handbookTitle: '線上冒險手冊',
    handbookDesc: '閱讀 8 章白話規則與實戰書寫範例',
    dismissReminder: '不要再提醒（關閉閃爍光暈提示）',
  },
  ja: {
    buttonLabel: '冒険ガイド',
    buttonAriaLabel: '冒険ガイドメニューを開く',
    menuTitle: '冒険者ガイド',
    tavernGuideTitle: '酒場の案内人',
    tavernGuideDesc: '遊び方を質問・マインドマップや音声案内を閲覧',
    handbookTitle: '旅人の手引き',
    handbookDesc: '全8章のルール解説と実践プレイ例を読む',
    dismissReminder: '今後表示しない（光彩ハイライトをオフにする）',
  },
  ko: {
    buttonLabel: '모험 안내',
    buttonAriaLabel: '모험 안내 메뉴 열기',
    menuTitle: '모험가 안내서',
    tavernGuideTitle: '선술집 길잡이',
    tavernGuideDesc: '플레이 질문하기, 마인드맵 및 음성 안내 보기',
    handbookTitle: '여행자 수첩',
    handbookDesc: '8개 챕터 규칙과 실전 서술 예시 읽기',
    dismissReminder: '다시 알리지 않기 (반짝임 강조 끄기)',
  },
  es: {
    buttonLabel: 'Guía',
    buttonAriaLabel: 'Abrir menú de la Guía del Aventurero',
    menuTitle: 'Guía del Aventurero',
    tavernGuideTitle: 'Guía de la Taberna',
    tavernGuideDesc: 'Haz preguntas sobre reglas, mapas mentales y audios',
    handbookTitle: 'Manual del Viajero',
    handbookDesc: 'Lee los 8 capítulos y ejemplos prácticos de escritura',
    dismissReminder: 'No volver a recordar (desactivar el brillo)',
  },
  'pt-BR': {
    buttonLabel: 'Guia',
    buttonAriaLabel: 'Abrir menu do Guia do Aventureiro',
    menuTitle: 'Guia do Aventureiro',
    tavernGuideTitle: 'Guia da Taverna',
    tavernGuideDesc: 'Tire dúvidas sobre regras, mapas mentais e áudios',
    handbookTitle: 'Manual do Viajante',
    handbookDesc: 'Leia os 8 capítulos e exemplos práticos de narração',
    dismissReminder: 'Não lembrar novamente (desativar brilho)',
  },
  fr: {
    buttonLabel: 'Guide',
    buttonAriaLabel: "Ouvrir le menu du Guide de l'Aventurier",
    menuTitle: "Guide de l'Aventurier",
    tavernGuideTitle: 'Passeur de la Taverne',
    tavernGuideDesc: 'Posez vos questions, explorez cartes mentales et audios',
    handbookTitle: 'Manuel du Voyageur',
    handbookDesc: 'Lire les 8 chapitres illustrés et exemples de jeu',
    dismissReminder: 'Ne plus me le rappeler (désactiver le halo)',
  },
  de: {
    buttonLabel: 'Leitfaden',
    buttonAriaLabel: 'Abenteurer-Leitfaden öffnen',
    menuTitle: 'Abenteurer-Leitfaden',
    tavernGuideTitle: 'Tavernen-Wegweiser',
    tavernGuideDesc: 'Regelfragen stellen, Mindmaps & Audioguides entdecken',
    handbookTitle: 'Handbuch für Reisende',
    handbookDesc: 'Alle 8 Kapitel und praktische Spielbeispiele lesen',
    dismissReminder: 'Nicht mehr erinnern (Leuchten ausschalten)',
  },
  ru: {
    buttonLabel: 'Справка',
    buttonAriaLabel: 'Открыть меню руководства искателя приключений',
    menuTitle: 'Руководство странника',
    tavernGuideTitle: 'Проводник из таверны',
    tavernGuideDesc: 'Вопросы по правилам, интеллект-карты и аудиогид',
    handbookTitle: 'Книга путешественника',
    handbookDesc: '8 глав правил и живые примеры игровых записей',
    dismissReminder: 'Больше не напоминать (отключить свечение)',
  },
  id: {
    buttonLabel: 'Panduan',
    buttonAriaLabel: 'Buka menu Panduan Petualang',
    menuTitle: 'Panduan Petualang',
    tavernGuideTitle: 'Pemandu Kedai',
    tavernGuideDesc: 'Tanya aturan main, lihat peta pikiran & panduan audio',
    handbookTitle: 'Buku Pegangan Pengelana',
    handbookDesc: 'Baca 8 bab aturan dan contoh penulisan cerita',
    dismissReminder: 'Jangan ingatkan lagi (matikan sorotan cahaya)',
  },
}
