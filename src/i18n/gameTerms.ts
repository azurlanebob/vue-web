import { SUPPORTED_LOCALES, type SupportedLocale } from './locales'

export function normalizeSupportedLocale(raw: string | undefined | null): SupportedLocale {
  const s = (raw || '').trim()
  if ((SUPPORTED_LOCALES as readonly string[]).includes(s)) {
    return s as SupportedLocale
  }
  const lower = s.toLowerCase()
  const matched = SUPPORTED_LOCALES.find((code) => code.toLowerCase() === lower)
  if (matched) return matched
  if (lower.startsWith('zh-tw') || lower.startsWith('zh-hk') || lower.startsWith('zh-hant')) return 'zh-TW'
  if (lower.startsWith('zh')) return 'zh-CN'
  if (lower.startsWith('pt')) return 'pt-BR'
  const base = lower.split(/[-_]/)[0] || ''
  const baseMatched = SUPPORTED_LOCALES.find((code) => code.toLowerCase() === base)
  return baseMatched ?? 'en'
}

export interface LocaleOption {
  code: SupportedLocale
  label: string
}

export const LOCALE_OPTIONS: readonly LocaleOption[] = [
  { code: 'en', label: 'English' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'zh-CN', label: '简体中文' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'es', label: 'Español' },
  { code: 'pt-BR', label: 'Português (Brasil)' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ru', label: 'Русский' },
  { code: 'id', label: 'Bahasa Indonesia' },
] as const

type LocaleDict = Record<SupportedLocale, string>
type TermTable = Record<string, LocaleDict>

const WEATHERS: TermTable = {
  晴朗微風: {
    en: 'Clear Breeze',
    'zh-TW': '晴朗微風',
    'zh-CN': '晴朗微风',
    ja: '晴天のそよ風',
    ko: '맑은 산들바람',
    es: 'Brisa Despejada',
    'pt-BR': 'Brisa Clara',
    fr: 'Brise Claire',
    de: 'Klare Brise',
    ru: 'Ясный бриз',
    id: 'Angin Cerah',
  },
  微風轉涼: {
    en: 'Chilly Breeze',
    'zh-TW': '微風轉涼',
    'zh-CN': '微风转凉',
    ja: '肌寒い風',
    ko: '서늘한 바람',
    es: 'Brisa Fresca',
    'pt-BR': 'Brisa Fria',
    fr: 'Brise Fraîche',
    de: 'Kühle Brise',
    ru: 'Прохладный ветер',
    id: 'Angin Sejuk',
  },
  細雨綿綿: {
    en: 'Gentle Drizzle',
    'zh-TW': '細雨綿綿',
    'zh-CN': '细雨绵绵',
    ja: 'しとしと小雨',
    ko: '가랑비',
    es: 'Llovizna Suave',
    'pt-BR': 'Chuvisco Suave',
    fr: 'Pluie Fine',
    de: 'Leichter Nieselregen',
    ru: 'Мелкий дождь',
    id: 'Gerimis Halus',
  },
  雷鳴暴雨: {
    en: 'Thunderstorm',
    'zh-TW': '雷鳴暴雨',
    'zh-CN': '雷鸣暴雨',
    ja: '雷鳴の豪雨',
    ko: '천둥 폭우',
    es: 'Tormenta Eléctrica',
    'pt-BR': 'Tempestade',
    fr: 'Orage Violent',
    de: 'Gewittersturm',
    ru: 'Гроза и ливень',
    id: 'Badai Petir',
  },
  初雪飄落: {
    en: 'First Snowfall',
    'zh-TW': '初雪飄落',
    'zh-CN': '初雪飘落',
    ja: '舞い落ちる初雪',
    ko: '첫눈',
    es: 'Primera Nevada',
    'pt-BR': 'Primeira Neve',
    fr: 'Première Neige',
    de: 'Erster Schnee',
    ru: 'Первый снег',
    id: 'Salju Pertama',
  },
  傾盆大雨: {
    en: 'Heavy Downpour',
    'zh-TW': '傾盆大雨',
    'zh-CN': '倾盆大雨',
    ja: '土砂降りの雨',
    ko: '폭우',
    es: 'Aguacero',
    'pt-BR': 'Chuva Forte',
    fr: 'Averse Battante',
    de: 'Starker Platzregen',
    ru: 'Проливной дождь',
    id: 'Hujan Deras',
  },
  濃霧瀰漫: {
    en: 'Dense Fog',
    'zh-TW': '濃霧瀰漫',
    'zh-CN': '浓雾弥漫',
    ja: '立ち込める濃霧',
    ko: '짙은 안개',
    es: 'Niebla Densa',
    'pt-BR': 'Nevoeiro Denso',
    fr: 'Brouillard Épais',
    de: 'Dichter Nebel',
    ru: 'Густой туман',
    id: 'Kabut Tebal',
  },
  薄霧瀰漫: {
    en: 'Light Mist',
    'zh-TW': '薄霧瀰漫',
    'zh-CN': '薄雾弥漫',
    ja: '淡い霧',
    ko: '옅은 안개',
    es: 'Bruma Ligera',
    'pt-BR': 'Névoa Leve',
    fr: 'Brume Légère',
    de: 'Leichter Dunst',
    ru: 'Лёгкая дымка',
    id: 'Kabut Tipis',
  },
  大雪紛飛: {
    en: 'Heavy Snowfall',
    'zh-TW': '大雪紛飛',
    'zh-CN': '大雪纷飞',
    ja: '吹き荒れる大雪',
    ko: '함박눈',
    es: 'Nevada Intensa',
    'pt-BR': 'Nevasca',
    fr: 'Forte Neige',
    de: 'Starker Schneefall',
    ru: 'Снегопад',
    id: 'Salju Lebat',
  },
  陰雲密佈: {
    en: 'Overcast Skies',
    'zh-TW': '陰雲密佈',
    'zh-CN': '阴云密布',
    ja: '曇り空',
    ko: '짙은 구름',
    es: 'Cielo nublado',
    'pt-BR': 'Céu nublado',
    fr: 'Ciel couvert',
    de: 'Bedeckter Himmel',
    ru: 'Пасмурно',
    id: 'Mendung Tebal',
  },
  狂風呼嘯: {
    en: 'Howling Gale',
    'zh-TW': '狂風呼嘯',
    'zh-CN': '狂风呼啸',
    ja: '吹き荒れる強風',
    ko: '거센 강풍',
    es: 'Vendaval aullante',
    'pt-BR': 'Vendaval uivante',
    fr: 'Vent violent',
    de: 'Heulender Sturmwind',
    ru: 'Шквальный ветер',
    id: 'Angin Kencang',
  },
  暴風驟雨: {
    en: 'Fierce Squall',
    'zh-TW': '暴風驟雨',
    'zh-CN': '暴风骤雨',
    ja: '暴風雨',
    ko: '폭풍우',
    es: 'Tempestad furiosa',
    'pt-BR': 'Tempestade violenta',
    fr: 'Tempête battante',
    de: 'Heftiger Unwettersturm',
    ru: 'Буря с ливнем',
    id: 'Badai Angin Hujan',
  },
  狂風暴雪: {
    en: 'Raging Blizzard',
    'zh-TW': '狂風暴雪',
    'zh-CN': '狂风暴雪',
    ja: '猛吹雪',
    ko: '거센 눈보라',
    es: 'Ventisca feroz',
    'pt-BR': 'Nevasca furiosa',
    fr: 'Blizzard déchaîné',
    de: 'Tobender Schneesturm',
    ru: 'Свирепая метель',
    id: 'Badai Salju',
  },
}

export interface WeatherCatalogOption {
  value: string
  key: string
  aliases: string[]
}

export const STANDARD_WEATHER_CATALOG: readonly WeatherCatalogOption[] = [
  { value: '晴朗微風', key: 'clear_breeze', aliases: ['clear', 'sunny', 'breeze', '晴天', '放晴', '晴朗'] },
  { value: '陰雲密佈', key: 'overcast', aliases: ['overcast', 'cloudy', '陰天', '烏雲', '陰雲'] },
  { value: '微風轉涼', key: 'cool_breeze', aliases: ['chilly', 'cool', 'breeze', '涼風', '寒風'] },
  { value: '狂風呼嘯', key: 'fierce_gale', aliases: ['gale', 'wind', 'windy', '狂風', '強風', '大風'] },
  { value: '細雨綿綿', key: 'light_rain', aliases: ['drizzle', 'light rain', '細雨', '小雨'] },
  { value: '傾盆大雨', key: 'heavy_rain', aliases: ['downpour', 'heavy rain', 'rain', '大雨', '豪雨'] },
  { value: '雷鳴暴雨', key: 'thunderstorm', aliases: ['thunderstorm', 'lightning', 'storm', '雷雨', '暴雨'] },
  { value: '暴風驟雨', key: 'squall_storm', aliases: ['squall', 'tempest', 'storm', '暴風雨', '驟雨'] },
  { value: '薄霧瀰漫', key: 'light_mist', aliases: ['mist', 'light fog', '薄霧', '起霧'] },
  { value: '濃霧瀰漫', key: 'dense_fog', aliases: ['dense fog', 'thick fog', 'fog', '濃霧', '大霧'] },
  { value: '初雪飄落', key: 'light_snow', aliases: ['light snow', 'snowfall', 'snow', '初雪', '飄雪'] },
  { value: '大雪紛飛', key: 'heavy_snow', aliases: ['heavy snow', 'snow', '大雪', '積雪'] },
  { value: '狂風暴雪', key: 'blizzard', aliases: ['blizzard', 'snowstorm', '暴風雪', '暴雪'] },
]

export const STANDARD_WEATHERS: readonly string[] = STANDARD_WEATHER_CATALOG.map((item) => item.value)

const TIMES_OF_DAY: TermTable = {
  清晨: {
    en: 'Dawn',
    'zh-TW': '清晨',
    'zh-CN': '清晨',
    ja: '早朝',
    ko: '새벽',
    es: 'Alba',
    'pt-BR': 'Alvorecer',
    fr: 'Aube',
    de: 'Morgengrauen',
    ru: 'Рассвет',
    id: 'Fajar',
  },
  正午: {
    en: 'Noon',
    'zh-TW': '正午',
    'zh-CN': '正午',
    ja: '正午',
    ko: '정오',
    es: 'Mediodía',
    'pt-BR': 'Meio-dia',
    fr: 'Midi',
    de: 'Mittag',
    ru: 'Полдень',
    id: 'Tengah Hari',
  },
  黃昏: {
    en: 'Dusk',
    'zh-TW': '黃昏',
    'zh-CN': '黄昏',
    ja: '黄昏',
    ko: '황혼',
    es: 'Ocaso',
    'pt-BR': 'Crepúsculo',
    fr: 'Crépuscule',
    de: 'Abenddämmerung',
    ru: 'Сумерки',
    id: 'Senja',
  },
  深夜: {
    en: 'Midnight',
    'zh-TW': '深夜',
    'zh-CN': '深夜',
    ja: '深夜',
    ko: '심야',
    es: 'Medianoche',
    'pt-BR': 'Madrugada',
    fr: 'Minuit',
    de: 'Tiefe Nacht',
    ru: 'Полночь',
    id: 'Tengah Malam',
  },
}

const SEASONS: TermTable = {
  春: { en: 'Spring', 'zh-TW': '春', 'zh-CN': '春', ja: '春', ko: '봄', es: 'Primavera', 'pt-BR': 'Primavera', fr: 'Printemps', de: 'Frühling', ru: 'Весна', id: 'Semi' },
  夏: { en: 'Summer', 'zh-TW': '夏', 'zh-CN': '夏', ja: '夏', ko: '여름', es: 'Verano', 'pt-BR': 'Verão', fr: 'Été', de: 'Sommer', ru: 'Лето', id: 'Panas' },
  秋: { en: 'Autumn', 'zh-TW': '秋', 'zh-CN': '秋', ja: '秋', ko: '가을', es: 'Otoño', 'pt-BR': 'Outono', fr: 'Automne', de: 'Herbst', ru: 'Осень', id: 'Gugur' },
  冬: { en: 'Winter', 'zh-TW': '冬', 'zh-CN': '冬', ja: '冬', ko: '겨울', es: 'Invierno', 'pt-BR': 'Inverno', fr: 'Hiver', de: 'Winter', ru: 'Зима', id: 'Dingin' },
}

const PERIODS: TermTable = {
  morning: { en: 'Morning', 'zh-TW': '早上', 'zh-CN': '早上', ja: '朝', ko: '아침', es: 'Mañana', 'pt-BR': 'Manhã', fr: 'Matin', de: 'Morgen', ru: 'Утро', id: 'Pagi' },
  noon: { en: 'Noon', 'zh-TW': '中午', 'zh-CN': '中午', ja: '昼', ko: '낮', es: 'Mediodía', 'pt-BR': 'Meio-dia', fr: 'Midi', de: 'Mittag', ru: 'Полдень', id: 'Siang' },
  afternoon: { en: 'Afternoon', 'zh-TW': '下午', 'zh-CN': '下午', ja: '午後', ko: '오후', es: 'Tarde', 'pt-BR': 'Tarde', fr: 'Après-midi', de: 'Nachmittag', ru: 'День', id: 'Sore' },
  evening: { en: 'Evening', 'zh-TW': '晚上', 'zh-CN': '晚上', ja: '夜', ko: '저녁', es: 'Noche', 'pt-BR': 'Noite', fr: 'Soir', de: 'Abend', ru: 'Вечер', id: 'Malam' },
}

const GENDERS: TermTable = {
  未指定: { en: 'Unspecified', 'zh-TW': '未指定', 'zh-CN': '未指定', ja: '未指定', ko: '미지정', es: 'Sin especificar', 'pt-BR': 'Não especificado', fr: 'Non précisé', de: 'Nicht festgelegt', ru: 'Не указан', id: 'Tidak ditentukan' },
  男性: { en: 'Male', 'zh-TW': '男性', 'zh-CN': '男性', ja: '男性', ko: '남성', es: 'Masculino', 'pt-BR': 'Masculino', fr: 'Masculin', de: 'Männlich', ru: 'Мужской', id: 'Pria' },
  女性: { en: 'Female', 'zh-TW': '女性', 'zh-CN': '女性', ja: '女性', ko: '여성', es: 'Femenino', 'pt-BR': 'Feminino', fr: 'Féminin', de: 'Weiblich', ru: 'Женский', id: 'Wanita' },
  中性: { en: 'Androgynous', 'zh-TW': '中性', 'zh-CN': '中性', ja: '中性的', ko: '중성적', es: 'Andrógino', 'pt-BR': 'Andrógino', fr: 'Androgyne', de: 'Androgyn', ru: 'Андрогинный', id: 'Netral' },
  其他: { en: 'Other', 'zh-TW': '其他', 'zh-CN': '其他', ja: 'その他', ko: '기타', es: 'Otro', 'pt-BR': 'Outro', fr: 'Autre', de: 'Sonstige', ru: 'Другой', id: 'Lainnya' },
}

const GENDER_ALIASES: Record<string, string> = {
  female: '女性',
  f: '女性',
  woman: '女性',
  女: '女性',
  女性: '女性',
  male: '男性',
  m: '男性',
  man: '男性',
  男: '男性',
  男性: '男性',
  neutral: '中性',
  androgynous: '中性',
  'non-binary': '中性',
  nonbinary: '中性',
  非二元: '中性',
  中性: '中性',
  other: '其他',
  其他: '其他',
  unspecified: '未指定',
  unknown: '未指定',
  未指定: '未指定',
}

const BODY_TYPES: TermTable = {
  一般體型: { en: 'Average Build', 'zh-TW': '一般體型', 'zh-CN': '一般体型', ja: '標準体型', ko: '보통 체형', es: 'Complexión Media', 'pt-BR': 'Porte Médio', fr: 'Stature Moyenne', de: 'Normalgewachsen', ru: 'Обычное', id: 'Postur Sedang' },
  纖細: { en: 'Slender', 'zh-TW': '纖細', 'zh-CN': '纤细', ja: '細身', ko: '날씬함', es: 'Esbelto', 'pt-BR': 'Esguio', fr: 'Mince', de: 'Schmal', ru: 'Стройное', id: 'Ramping' },
  精實: { en: 'Lean & Athletic', 'zh-TW': '精實', 'zh-CN': '精实', ja: '引き締まった', ko: '탄탄함', es: 'Atlético', 'pt-BR': 'Atlético', fr: 'Athlétique', de: 'Drahtig', ru: 'Подтянутое', id: 'Atletis' },
  勻稱: { en: 'Balanced', 'zh-TW': '勻稱', 'zh-CN': '匀称', ja: '均整の取れた', ko: '균형 잡힌', es: 'Proporcionado', 'pt-BR': 'Proporcional', fr: 'Équilibré', de: 'Ausgewogen', ru: 'Пропорциональное', id: 'Proporsional' },
  高大結實: { en: 'Tall & Sturdy', 'zh-TW': '高大結實', 'zh-CN': '高大结实', ja: '大柄で頑強', ko: '크고 단단함', es: 'Alto y Fuerte', 'pt-BR': 'Alto e Forte', fr: 'Grand et Robuste', de: 'Groß & Kräftig', ru: 'Высокое и крепкое', id: 'Tinggi & Kekar' },
  嬌小靈巧: { en: 'Petite & Nimble', 'zh-TW': '嬌小靈巧', 'zh-CN': '娇小灵巧', ja: '小柄で俊敏', ko: '작고 날렵함', es: 'Menudo y Ágil', 'pt-BR': 'Baixo e Ágil', fr: 'Menu et Agile', de: 'Zierlich & Flink', ru: 'Невысокое и ловкое', id: 'Kecil & Lincah' },
  壯碩: { en: 'Burly', 'zh-TW': '壯碩', 'zh-CN': '壮硕', ja: '筋骨隆々', ko: '건장함', es: 'Corpulento', 'pt-BR': 'Robusto', fr: 'Corpulent', de: 'Stämmig', ru: 'Коренастое', id: 'Tegap' },
  魁梧: { en: 'Broad & Burly', 'zh-TW': '魁梧', 'zh-CN': '魁梧', ja: '逞しい', ko: '우람함', es: 'Fornido', 'pt-BR': 'Corpulento', fr: 'Costaud', de: 'Kräftig', ru: 'Мощное', id: 'Kekar' },
  高大: { en: 'Tall', 'zh-TW': '高大', 'zh-CN': '高大', ja: '長身', ko: '키가 큼', es: 'Alto', 'pt-BR': 'Alto', fr: 'Grand', de: 'Groß', ru: 'Высокое', id: 'Tinggi' },
  修長: { en: 'Lithe & Tall', 'zh-TW': '修長', 'zh-CN': '修长', ja: '長身でしなやか', ko: '길고 유연함', es: 'Alto y Estilizado', 'pt-BR': 'Alto e Esbelto', fr: 'Élancée', de: 'Schlank & Groß', ru: 'Высокое и статное', id: 'Jangkung' },
}

const BODY_TYPE_ALIASES: Record<string, string> = {
  average: '一般體型',
  normal: '一般體型',
  medium: '一般體型',
  一般體型: '一般體型',
  一般体型: '一般體型',
  slender: '纖細',
  slim: '纖細',
  thin: '纖細',
  纖細: '纖細',
  纤细: '纖細',
  athletic: '精實',
  lean: '精實',
  精實: '精實',
  精实: '精實',
  balanced: '勻稱',
  勻稱: '勻稱',
  匀称: '勻稱',
  muscular: '壯碩',
  壯碩: '壯碩',
  壮硕: '壯碩',
  heavy: '魁梧',
  burly: '魁梧',
  stout: '魁梧',
  魁梧: '魁梧',
  tall: '高大',
  高大: '高大',
  lithe: '修長',
  修長: '修長',
  修长: '修長',
  petite: '嬌小靈巧',
  嬌小靈巧: '嬌小靈巧',
  娇小灵巧: '嬌小靈巧',
  高大結實: '高大結實',
  高大结实: '高大結實',
}

const APPEARANCE_LABELS: TermTable = {
  ordinary: { en: 'Ordinary Look (Default)', 'zh-TW': '一般長相（預設）', 'zh-CN': '一般长相（默认）', ja: '平凡な顔立ち（標準）', ko: '평범한 인상 (기본)', es: 'Aspecto Común', 'pt-BR': 'Aparência Comum', fr: 'Allure Ordinaire', de: 'Alltäglich (Standard)', ru: 'Обычный вид', id: 'Wajah Biasa (Bawaan)' },
  stunning: { en: 'Striking Beauty', 'zh-TW': '出眾容貌', 'zh-CN': '出众容貌', ja: '際立つ美貌', ko: '빼어난 미모', es: 'Belleza Deslumbrante', 'pt-BR': 'Beleza Marcante', fr: 'Beauté Saisissante', de: 'Betörende Schönheit', ru: 'Редкая красота', id: 'Pesona Memukau' },
  travel_worn: { en: 'Weathered Traveler', 'zh-TW': '風塵旅裝', 'zh-CN': '风尘旅装', ja: '旅塵を纏う旅装', ko: '바람 묻은 여행복', es: 'Atuendo de Viajero', 'pt-BR': 'Traje de Viagem', fr: 'Tenue de Voyage', de: 'Reisekleidung', ru: 'Походный вид', id: 'Busana Pengelana' },
  noble_refined: { en: 'Refined & Radiant', 'zh-TW': '講究微光', 'zh-CN': '讲究微光', ja: '端正な気品', ko: '정갈한 귀품', es: 'Porte Refinado', 'pt-BR': 'Porte Refinado', fr: 'Allure Raffinée', de: 'Edle Erscheinung', ru: 'Изысканный облик', id: 'Anggun Terawat' },
  mysterious_hooded: { en: 'Dark Hooded Cloak', 'zh-TW': '深色兜帽', 'zh-CN': '深色兜帽', ja: '深色のフード', ko: '어두운 두건 망토', es: 'Capucha Oscura', 'pt-BR': 'Capuz Sombrio', fr: 'Capuche Sombre', de: 'Dunkle Kapuze', ru: 'Тёмный капюшон', id: 'Jubah Berkerudung' },
  rugged_mercenary: { en: 'Seasoned & Rugged', 'zh-TW': '歷練風霜', 'zh-CN': '历练风霜', ja: '歴戦の風貌', ko: '노련한 풍채', es: 'Curtido en Batalla', 'pt-BR': 'Curtido pela Estrada', fr: 'Traits Aguerris', de: 'Wettergegerbt', ru: 'Суровый облик', id: 'Tangguh Berpengalaman' },
}

const APPEARANCE_NOTES: TermTable = {
  ordinary: { en: 'Ordinary appearance', 'zh-TW': '一般長相', 'zh-CN': '一般长相', ja: '平凡な外見', ko: '평범한 외모', es: 'Apariencia común', 'pt-BR': 'Aparência comum', fr: 'Apparence ordinaire', de: 'Unauffälliges Aussehen', ru: 'Обычная внешность', id: 'Penampilan biasa' },
  stunning: { en: 'Unforgettable beauty with serene, captivating grace', 'zh-TW': '出眾容貌，清冽絕美令人過目難忘', 'zh-CN': '出众容貌，清冽绝美令人过目难忘', ja: '記憶に刻まれる清冽で際立つ美貌', ko: '쉽게 잊히지 않는 맑고 빼어난 미모', es: 'Belleza inolvidable de serena e imponente elegancia', 'pt-BR': 'Beleza inesquecível de graça serena e cativante', fr: 'Beauté inoubliable à la grâce sereine et saisissante', de: 'Unvergessliche Schönheit von ruhiger, fesselnder Anmut', ru: 'Незабываемая красота с ясной, пленительной грацией', id: 'Ketampanan atau kecantikan menawan yang sulit dilupakan' },
  travel_worn: { en: 'Dusty travel cloak with a calm gaze', 'zh-TW': '風塵僕僕的旅裝，神色平靜', 'zh-CN': '风尘仆仆的旅装，神色平静', ja: '旅塵にまみれた旅装と落ち着いた眼差し', ko: '먼지 묻은 여행복과 차분한 눈빛', es: 'Ropas de viaje polvorientas y mirada serena', 'pt-BR': 'Roupas de viagem empoeiradas e olhar calmo', fr: 'Tenue de voyage poussiéreuse et regard serein', de: 'Staubige Reisekleidung und ruhiger Blick', ru: 'Пыльный дорожный плащ и спокойный взгляд', id: 'Pakaian perjalanan berdebu dengan tatapan tenang' },
  noble_refined: { en: 'Neatly tailored attire with a subtle dignified poise', 'zh-TW': '衣著整潔考究、舉止帶著微光般的貴氣', 'zh-CN': '衣着整洁考究、举止带着微光般的贵气', ja: '整った装いとほのかな気品ある立ち居振る舞い', ko: '단정한 복장과 은은한 기품', es: 'Atuendo cuidado y porte sutilmente noble', 'pt-BR': 'Traje elegante e postura sutilmente nobre', fr: 'Tenue soignée et maintien empreint de noblesse', de: 'Gepflegte Kleidung und würdevolle Haltung', ru: 'Опрятный наряд и благородная осанка', id: 'Busana rapi dengan pembawaan berwibawa' },
  mysterious_hooded: { en: 'Cloaked in a dark hood, quiet and hard to read', 'zh-TW': '身披深色兜帽斗篷，神態低調難測', 'zh-CN': '身披深色兜帽斗篷，神态低调难测', ja: '深いフードを纏い、控えめで捉えどころがない', ko: '어두운 두건 망토를 걸친 조용하고 속을 알 수 없는 인상', es: 'Cubierto por una capucha oscura, discreto e inescrutable', 'pt-BR': 'Coberto por um capuz escuro, discreto e enigmático', fr: 'Drapé d’une cape sombre, discret et impénétrable', de: 'In einen dunklen Kapuzenmantel gehüllt, schwer zu lesen', ru: 'В тёмном плаще с капюшоном, сдержанный и загадочный', id: 'Berbalut jubah gelap, tenang dan sulit ditebak' },
  rugged_mercenary: { en: 'Weathered features shaped by years on the road', 'zh-TW': '眉宇間帶著歷練風霜的粗獷輪廓', 'zh-CN': '眉宇间带着历练风霜的粗犷轮廓', ja: '旅路の歳月を感じさせる精悍な顔立ち', ko: '세월의 풍파가 느껴지는 강인한 윤곽', es: 'Facciones curtidas por largos caminos', 'pt-BR': 'Traços rústicos moldados por longas estradas', fr: 'Traits burinés par les épreuves de la route', de: 'Markante Züge, gezeichnet von langen Wegen', ru: 'Суровые черты, закалённые в странствиях', id: 'Raut wajah tangguh ditempa perjalanan panjang' },
}

const EQUIPMENTS: TermTable = {
  木製旅杖: { en: 'Wooden Traveler Staff', 'zh-TW': '木製旅杖', 'zh-CN': '木制旅杖', ja: '木の旅杖', ko: '나무 지팡이', es: 'Bastón de Madera', 'pt-BR': 'Cajado de Madeira', fr: 'Bâton de Voyage', de: 'Hölzerner Wanderstab', ru: 'Деревянный посох', id: 'Tongkat Kayu' },
  麻布行囊: { en: 'Linen Travel Pack', 'zh-TW': '麻布行囊', 'zh-CN': '麻布行囊', ja: '麻布の背負い袋', ko: '삼베 배낭', es: 'Morral de Lino', 'pt-BR': 'Mochila de Linho', fr: 'Besace en Lin', de: 'Leinenbündel', ru: 'Холщовый мешок', id: 'Tas Kain Linen' },
  防風銅提燈: { en: 'Brass Storm Lantern', 'zh-TW': '防風銅提燈', 'zh-CN': '防风铜提灯', ja: '真鍮の防風ランタン', ko: '황동 방풍 랜턴', es: 'Farol de Latón', 'pt-BR': 'Lanterna de Latão', fr: 'Lanterne en Laiton', de: 'Messing-Sturmlaterne', ru: 'Медный фонарь', id: 'Lentera Tembaga' },
  略微生鏽的鐵錘: { en: 'Slightly Rusted Hammer', 'zh-TW': '略微生鏽的鐵錘', 'zh-CN': '略微生锈的铁锤', ja: '少し錆びた鉄槌', ko: '살짝 녹슨 철망치', es: 'Martillo Oxidado', 'pt-BR': 'Martelo Enferrujado', fr: 'Marteau Rouillé', de: 'Leicht rostiger Hammer', ru: 'Ржавый молот', id: 'Palu Besi Berkarat' },
  刻有聖徽的舊斗篷: { en: 'Worn Cloak with Sacred Crest', 'zh-TW': '刻有聖徽的舊斗篷', 'zh-CN': '刻有圣徽的旧斗篷', ja: '聖紋入りの古びた外套', ko: '성휘가 새겨진 낡은 망토', es: 'Capa con Emblema Sagrado', 'pt-BR': 'Capa com Brasão Sagrado', fr: 'Cape au Sceau Sacré', de: 'Alter Mantel mit Siegel', ru: 'Плащ со святым знаком', id: 'Jubah Bersimbol Suci' },
  舊草藥皮囊: { en: 'Worn Herb Satchel', 'zh-TW': '舊草藥皮囊', 'zh-CN': '旧草药皮囊', ja: '古びた薬草革袋', ko: '낡은 약초 가죽주머니', es: 'Bolsa de Hierbas', 'pt-BR': 'Bolsa de Ervas', fr: 'Bourse d’Herboriste', de: 'Alter Kräuterbeutel', ru: 'Кожаный мешочек с травами', id: 'Kantong Ramuan Tua' },
}

const RACES_LOCALIZED: Record<string, { name: LocaleDict; tagline: LocaleDict; visibleTraits: LocaleDict; loreHint: LocaleDict }> = {
  人類: {
    name: { en: 'Human', 'zh-TW': '人類', 'zh-CN': '人类', ja: '人間', ko: '인간', es: 'Humano', 'pt-BR': 'Humano', fr: 'Humain', de: 'Mensch', ru: 'Человек', id: 'Manusia' },
    tagline: { en: 'Versatile & Resilient', 'zh-TW': '平凡多樣・適應力強', 'zh-CN': '平凡多样・适应力强', ja: '多様で適応力に富む', ko: '다채롭고 강인한 적응력', es: 'Versátil y Tenaz', 'pt-BR': 'Versátil e Resiliente', fr: 'Polyvalent et Tenace', de: 'Vielseitig & Zäh', ru: 'Разносторонние и стойкие', id: 'Adaptif & Tangguh' },
    visibleTraits: {
      en: 'Everyday proportions and features, commonly dark or chestnut hair and brown eyes, without pointed ears or scales.',
      'zh-TW': '五官與身形貼近常人，常見黑髮或栗棕髮與深色雙瞳，無尖耳或鱗片等異族標記。',
      'zh-CN': '五官与身形贴近常人，常见黑发或栗棕发与深色双瞳，无尖耳或鳞片等异族标记。',
      ja: '人並みの顔立ちと体格で、黒髪や栗毛に濃い瞳が多く、尖った耳や鱗などの異種族的特徴はありません。',
      ko: '평범한 이목구비와 체격에 검은 머리나 밤색 머리가 흔하며, 뾰족한 귀나 비늘 같은 이종족 특징이 없습니다.',
      es: 'Rasgos y complexión comunes, cabello castaño u oscuro, sin orejas puntiagudas ni escamas.',
      'pt-BR': 'Traços e porte comuns, cabelos castanhos ou escuros, sem orelhas pontudas ou escamas.',
      fr: 'Traits et carrure communs, cheveux bruns ou noirs, sans oreilles pointues ni écailles.',
      de: 'Alltägliche Züge und Statur, dunkles oder kastanienbraunes Haar, ohne spitze Ohren oder Schuppen.',
      ru: 'Обычные черты и сложение, тёмные или каштановые волосы, без острых ушей или чешуи.',
      id: 'Ciri dan postur biasa, berambut hitam atau cokelat tua, tanpa telinga runcing atau sisik.',
    },
    loreHint: {
      en: 'Found in every tavern and kingdom, forging legends not by birthright but through craft and stories.',
      'zh-TW': '遍佈各大王國與酒館的常見旅人，不靠天生異能立足，全憑歷練、技藝與故事寫出傳奇。',
      'zh-CN': '遍布各大王国与酒馆的常见旅人，不靠天生异能立足，全凭历练、技艺与故事写出传奇。',
      ja: '各地の王国や酒場に現れる旅人たち。生まれつきの異能ではなく、経験と技、物語で伝説を紡ぎます。',
      ko: '각국과 선술집 어디서나 볼 수 있는 여행자들로, 타고난 이능보다 경험과 기술로 전설을 씁니다.',
      es: 'Presentes en cada reino y taberna; forjan su leyenda mediante experiencia y relatos.',
      'pt-BR': 'Presentes em todos os reinos e tavernas; constroem lendas pela experiência e histórias.',
      fr: 'Présents dans chaque royaume et taverne, ils forgent leur légende par le métier et le récit.',
      de: 'In jedem Königreich anzutreffen; schreiben Legenden durch Erfahrung und Taten.',
      ru: 'Встречаются во всех королевствах; их легенды рождаются не из магии крови, а из опыта и дел.',
      id: 'Tersebar di berbagai kerajaan dan kedai, menempa legenda lewat pengalaman dan kisah.',
    },
  },
  精靈: {
    name: { en: 'Elf', 'zh-TW': '精靈', 'zh-CN': '精灵', ja: 'エルフ', ko: '엘프', es: 'Elfo', 'pt-BR': 'Elfo', fr: 'Elfe', de: 'Elf', ru: 'Эльф', id: 'Elf' },
    tagline: { en: 'Long-Lived & Sylvan Grace', 'zh-TW': '長壽優雅・森野靈氣', 'zh-CN': '长寿优雅・森野灵气', ja: '長寿で優雅・森の気品', ko: '장수하고 우아한 숲의 영기', es: 'Longevo y Silvano', 'pt-BR': 'Longevo e Gracioso', fr: 'Longévif et Gracieux', de: 'Langlebig & Anmutig', ru: 'Долгожитель леса', id: 'Berumur Panjang & Anggun' },
    visibleTraits: {
      en: 'Slender pointed ears, poised features, often silver-white, flaxen gold, or emerald hair with effortless grace.',
      'zh-TW': '修長尖耳、清冽勻稱的五官輪廓，髮色多偏向銀白、亞麻金或翠綠，舉止輕盈從容。',
      'zh-CN': '修长尖耳、清冽匀称的五官轮廓，发色多偏向银白、亚麻金或翠绿，举止轻盈从容。',
      ja: '細長い尖耳と端正な顔立ち、銀白や亜麻色・翠の髪を持ち、軽やかで落ち着いた所作を見せます。',
      ko: '길고 뾰족한 귀와 청아한 윤곽, 은백색이나 금빛, 비취색 머리카락에 우아한 몸가짐을 지녔습니다.',
      es: 'Orejas largas y puntiagudas, facciones serenas, cabello plateado, dorado o esmeralda.',
      'pt-BR': 'Orelhas longas e pontudas, feições serenas, cabelos prateados, dourados ou esmeralda.',
      fr: 'Longues oreilles pointues, traits raffinés, chevelure argentée, dorée ou émeraude.',
      de: 'Lange spitze Ohren, ebenmäßige Züge, silberweißes, flachsblondes oder smaragdfarbenes Haar.',
      ru: 'Длинные острые уши, утончённые черты, серебристые, золотистые или изумрудные волосы.',
      id: 'Telinga runcing ramping, raut wajah tenang, rambut perak, keemasan, atau zamrud.',
    },
    loreHint: {
      en: 'Attuned to nature magic and ancient ballads, carrying quiet detachment across centuries.',
      'zh-TW': '天性敏銳且壽命遠勝常人，對自然魔力與古老歌謠有深厚感知，常帶有一分疏離與沉靜。',
      'zh-CN': '天性敏锐且寿命远胜常人，对自然魔力与古老歌谣有深厚感知，常带有一分疏离与沉静。',
      ja: '自然魔力と古の歌に通じ、常人を遥かに超える寿命ゆえの静謐さを纏います。',
      ko: '자연 마력과 고대 시가에 민감하며 긴 세월에서 비롯된 고요한 기운을 지닙니다.',
      es: 'Afines a la magia natural y cantos antiguos, con serenidad centenaria.',
      'pt-BR': 'Sintonizados com a magia natural e canções antigas, de postura serena e distante.',
      fr: 'Liés à la magie sylvestre et aux chants anciens, empreints d’une calme distance.',
      de: 'Mit Naturmagie und alten Liedern vertraut, oft von stiller Gelassenheit geprägt.',
      ru: 'Тонко чувствуют магию природы и древние баллады, храня вековое спокойствие.',
      id: 'Peka terhadap sihir alam dan balada kuno dengan ketenangan lintas abad.',
    },
  },
  半精靈: {
    name: { en: 'Half-Elf', 'zh-TW': '半精靈', 'zh-CN': '半精灵', ja: 'ハーフエルフ', ko: '하프엘프', es: 'Semielfo', 'pt-BR': 'Meio-Elfo', fr: 'Demi-Elfe', de: 'Halbelf', ru: 'Полуэльф', id: 'Half-Elf' },
    tagline: { en: 'Two Bloodlines in Harmony', 'zh-TW': '雙脈交會・剛柔並濟', 'zh-CN': '双脉交会・刚柔并济', ja: '二つの血脈の調和', ko: '두 혈통의 조화', es: 'Dos Linajes en Armonía', 'pt-BR': 'Duas Linhagens em Harmonia', fr: 'Deux Lignées Unies', de: 'Zwei Blutlinien vereint', ru: 'Союз двух кровей', id: 'Harmoni Dua Darah' },
    visibleTraits: {
      en: 'Softly tapered ears and balanced features blending elven grace with human warmth.',
      'zh-TW': '耳尖略呈微弧尖形、輪廓柔和立體，兼有精靈的靈氣與人類的親和感。',
      'zh-CN': '耳尖略呈微弧尖形、轮廓柔和立体，兼有精灵的灵气与人类的亲和感。',
      ja: '緩やかに尖った耳と柔らかな輪郭を持ち、エルフの気品と人間の親しみやすさを併せ持ちます。',
      ko: '완만하게 뾰족한 귀와 부드러운 윤곽으로 엘프의 영기와 인간의 친화력을 모두 지녔습니다.',
      es: 'Orejas suavemente afiladas que unen la gracia élfica y la calidez humana.',
      'pt-BR': 'Orelhas levemente pontudas que unem a graça élfica e o calor humano.',
      fr: 'Oreilles légèrement effilées mêlant grâce elfique et chaleur humaine.',
      de: 'Sanft zugespitzte Ohren, die elfische Anmut mit menschlicher Herzlichkeit verbinden.',
      ru: 'Слегка заострённые уши и мягкие черты, сочетающие грацию эльфов и теплоту людей.',
      id: 'Ujung telinga agak runcing yang memadukan keanggunan elf dan kehangatan manusia.',
    },
    loreHint: {
      en: 'Walkers between human towns and sylvan groves, fluent in both mortal customs and forest winds.',
      'zh-TW': '游走於人類城鎮與精靈聚落之間的旅者，既懂得世俗人情，也保留了對風與林木的微弱感應。',
      'zh-CN': '游走于人类城镇与精灵聚落之间的旅者，既懂得世俗人情，也保留了对风与林木的微弱感应。',
      ja: '人間の街とエルフの里を行き来し、人情にも森の風にも通じた旅人です。',
      ko: '인간 마을과 엘프 숲을 오가며 세상 물정과 숲의 바람을 모두 이해하는 여행자입니다.',
      es: 'Viajeros entre ciudades humanas y bosques élficos, atentos a costumbres y vientos.',
      'pt-BR': 'Viajantes entre cidades humanas e bosques élficos, atentos aos costumes e aos ventos.',
      fr: 'Voyageurs entre cités humaines et bois elfiques, sensibles aux coutumes comme aux vents.',
      de: 'Wanderer zwischen Menschenstädten und Elfenhainen.',
      ru: 'Странники между людскими городами и эльфийскими рощами.',
      id: 'Pengelana di antara kota manusia dan hutan elf yang memahami adat dan angin rimba.',
    },
  },
  矮人: {
    name: { en: 'Dwarf', 'zh-TW': '矮人', 'zh-CN': '矮人', ja: 'ドワーフ', ko: '드워프', es: 'Enano', 'pt-BR': 'Anão', fr: 'Nain', de: 'Zwerg', ru: 'Гном', id: 'Dwarf' },
    tagline: { en: 'Iron-Forged & Steadfast', 'zh-TW': '鋼鐵鍛魂・堅實敦厚', 'zh-CN': '钢铁锻魂・坚实敦厚', ja: '鋼の魂・堅実剛健', ko: '강철의 혼 · 굳건함', es: 'Alma de Hierro', 'pt-BR': 'Alma Forjada no Ferro', fr: 'Âme Forgée & Solide', de: 'Stahlgeschmiedet & Treu', ru: 'Закалённый в кузне', id: 'Jiwa Besi & Kokoh' },
    visibleTraits: {
      en: 'Stocky broad-shouldered build, often braided beards, and weathered hands marked by forge work.',
      'zh-TW': '身形結實敦厚、肩背寬闊，多蓄濃密絡腮鬍或厚實編辮，雙手佈滿鍛打與勞作痕跡。',
      'zh-CN': '身形结实敦厚、肩背宽阔，多蓄浓密络腮胡或厚实编辫，双手布满锻打与劳作痕迹。',
      ja: 'がっしりした体格に広い肩幅、豊かな髭や編み込みを持ち、鍛冶の跡が刻まれた手をしています。',
      ko: '단단하고 다부진 체격에 넓은 어깨, 땋은 수염과 대장장이의 손길 흔적이 남아 있습니다.',
      es: 'Complexión robusta, hombros anchos, barba trenzada y manos curtidas por la forja.',
      'pt-BR': 'Porte robusto, ombros largos, barba trançada e mãos marcadas pela forja.',
      fr: 'Carrure trapue, épaules larges, barbe tressée et mains marquées par la forge.',
      de: 'Kräftige Statur, breite Schultern, geflochtener Bart und von der Schmiede gezeichnete Hände.',
      ru: 'Коренастое сложение, широкие плечи, густая борода и мозолистые руки кузнеца.',
      id: 'Tubuh kekar berbahu lebar, janggut kepang, dan tangan penuh jejak tempaan.',
    },
    loreHint: {
      en: 'Mountain folk bound by oath, craft, and ale—blunt and dependable in any tavern.',
      'zh-TW': '重視承諾與工藝的山地子民，天生親近鍛鐵、礦石與烈酒，在酒館裡往往是最直爽可靠的存在。',
      'zh-CN': '重视承诺与工艺的山地子民，天生亲近锻铁、矿石与烈酒，在酒馆里往往是最直爽可靠的存在。',
      ja: '約束と職人技、強い酒を愛する山の民。酒場では最も率直で頼れる存在です。',
      ko: '약속과 장인정신, 독한 술을 중시하는 산의 백성으로 믿음직스럽습니다.',
      es: 'Pueblo de montaña fiel a su palabra, la forja y la cerveza.',
      'pt-BR': 'Povo das montanhas fiel à palavra, à forja e à boa cerveja.',
      fr: 'Peuple des montagnes fidèle à sa parole, à la forge et à la bière.',
      de: 'Bergvolk voller Treue, Handwerkskunst und Vorliebe für gutes Bier.',
      ru: 'Горный народ, верный слову, ремеслу и крепкому элю.',
      id: 'Kaum pegunungan yang menjunjung janji, tempaan besi, dan bir kedai.',
    },
  },
  獸人: {
    name: { en: 'Orc', 'zh-TW': '獸人', 'zh-CN': '兽人', ja: 'オーク', ko: '오크', es: 'Orco', 'pt-BR': 'Orc', fr: 'Orque', de: 'Ork', ru: 'Орк', id: 'Orc' },
    tagline: { en: 'Fierce & Honor-Bound', 'zh-TW': '荒原血性・剛猛無畏', 'zh-CN': '荒原血性・刚猛无畏', ja: '荒野の闘志・剛毅果敢', ko: '황야의 투지 · 무쌍', es: 'Feroz y Honorable', 'pt-BR': 'Feroz e Honrado', fr: 'Féroce et Loyal', de: 'Wild & Ehrenhaft', ru: 'Свирепый и верный', id: 'Gagah & Terhormat' },
    visibleTraits: {
      en: 'Tall muscular frame, subtle lower tusks, olive-gray or bronze skin, and strong angular brow.',
      'zh-TW': '體格高大健壯，下顎微露犬齒、膚色偏灰綠或古銅，眉骨與肩線粗獷剛硬。',
      'zh-CN': '体格高大健壮，下颌微露犬齿、肤色偏灰绿或古铜，眉骨与肩线粗犷刚硬。',
      ja: '大柄で屈強な体格、下顎の牙と灰緑や褐色の肌、鋭く力強い眉骨が特徴です。',
      ko: '크고 건장한 체격에 아래턱의 송곳니, 회록색이나 구릿빛 피부와 강인한 윤곽을 지녔습니다.',
      es: 'Gran estatura muscular, colmillos inferiores visibles, piel verdosa o bronceada.',
      'pt-BR': 'Grande porte muscular, presas inferiores visíveis, pele esverdeada ou bronzeada.',
      fr: 'Stature imposante, canines saillantes, peau gris-vert ou bronze, traits anguleux.',
      de: 'Muskulöse Statur, sichtbare Hauer, graugrüne oder bronzene Haut, markante Brauen.',
      ru: 'Мощное телосложение, заметные клыки, серо-зелёная или бронзовая кожа.',
      id: 'Tubuh tinggi berotot, taring bawah terlihat, kulit hijau kelabu atau perunggu.',
    },
    loreHint: {
      en: 'Warrior kin valuing strength, intuition, and fierce loyalty to trusted companions.',
      'zh-TW': '崇尚力量、榮譽與直覺的戰士血脈，初見常令人敬畏三分，但對認可的同伴極為忠誠。',
      'zh-CN': '崇尚力量、荣誉与直觉的战士血脉，初见常令人敬畏三分，但对认可的同伴极为忠诚。',
      ja: '力と誇り、直感を重んじる戦士の血統。認めた仲間には揺るがぬ忠義を示します。',
      ko: '힘과 명예, 직관을 중시하며 인정한 동료에게는 깊은 충성을 바칩니다.',
      es: 'Estirpe guerrera que honra la fuerza y la lealtad absoluta a sus aliados.',
      'pt-BR': 'Linhagem guerreira que preza força, honra e lealdade aos aliados.',
      fr: 'Lignée guerrière attachée à la force, à l’honneur et à la loyauté.',
      de: 'Kriegerblut voller Stolz, Instinkt und tiefer Treue zu Gefährten.',
      ru: 'Воинственный род, ценящий силу, честь и верность соратникам.',
      id: 'Keturunan petarung yang menjunjung kehormatan dan kesetiaan.',
    },
  },
  龍裔: {
    name: { en: 'Dragonborn', 'zh-TW': '龍裔', 'zh-CN': '龙裔', ja: '竜人（ドラゴンボーン）', ko: '드래곤본', es: 'Dracónido', 'pt-BR': 'Draconato', fr: 'Drakéide', de: 'Drachenblütiger', ru: 'Драконорождённый', id: 'Dragonborn' },
    tagline: { en: 'Draconic Presence & Poise', 'zh-TW': '古龍餘韻・威嚴熾烈', 'zh-CN': '古龙余韵・威严炽烈', ja: '古竜の威厳・灼熱の血', ko: '고대 용의 위엄', es: 'Presencia Dracónica', 'pt-BR': 'Presença Dracônica', fr: 'Présence Draconique', de: 'Drachenhafte Würde', ru: 'Драконье величие', id: 'Wibawa Naga Kuno' },
    visibleTraits: {
      en: 'Fine scale patterns along cheeks, neck, or hands, golden or amber slit pupils, and commanding poise.',
      'zh-TW': '臉頰、頸側或手背覆有細緻龍鱗紋理，瞳孔呈金色或琥珀色豎瞳，神態沉穩威嚴。',
      'zh-CN': '脸颊、颈侧或手背覆有细致龙鳞纹理，瞳孔呈金色或琥珀色竖瞳，神态沉稳威严。',
      ja: '頬や首筋、手の甲に細やかな竜鱗が浮かび、黄金や琥珀の縦瞳に威厳ある佇まいを宿します。',
      ko: '뺨과 목, 손등에 섬세한 용 비늘이 있고 금빛 또는 호박색 세로 동공을 지녔습니다.',
      es: 'Escamas finas en mejillas y manos, pupilas doradas verticales y porte imponente.',
      'pt-BR': 'Escamas finas nas faces e mãos, pupilas verticais douradas e porte imponente.',
      fr: 'Écailles fines sur les joues et les mains, pupilles fendues dorées, port majestueux.',
      de: 'Feine Schuppen an Wangen und Händen, goldene Schlitzpupillen, erhabene Haltung.',
      ru: 'Тонкая чешуя на щеках и руках, золотые вертикальные зрачки, величественная осанка.',
      id: 'Sisik halus di pipi, leher, atau tangan, pupil vertikal emas, berwibawa.',
    },
    loreHint: {
      en: 'Heirs of ancient draconic blood carrying elemental resonance and quiet authority.',
      'zh-TW': '體內流淌遠古龍族稀薄血脈的後裔，自帶令常人側目的異質威壓，舉手投足隱含元素共鳴。',
      'zh-CN': '体内流淌远古龙族稀薄血脉的后裔，自带令常人侧目的异质威压，举手投足隐含元素共鸣。',
      ja: '古竜の血を継ぐ者たち。その一挙手一投足に元素の共鳴と威圧感が滲みます。',
      ko: '고대 용의 혈맥을 이어받아 원소의 공명과 위엄을 지닌 후예들입니다.',
      es: 'Herederos de sangre dracónica antigua, con aura elemental natural.',
      'pt-BR': 'Herdeiros do sangue dracônico antigo, com sutil ressonância elemental.',
      fr: 'Héritiers d’un ancien sang draconique, rayonnant d’une résonance élémentaire.',
      de: 'Erben alten Drachenblutes mit spürbarer elementarer Resonanz.',
      ru: 'Наследники древней крови драконов, хранящие отголосок стихий.',
      id: 'Pewaris darah naga kuno dengan resonansi elemen alami.',
    },
  },
  星詠混血: {
    name: { en: 'Astral-Blooded', 'zh-TW': '星詠混血', 'zh-CN': '星咏混血', ja: '星詠みの混血', ko: '성영 혼혈', es: 'Estelar Mestizo', 'pt-BR': 'Mestiço Estelar', fr: 'Sang-Astral', de: 'Sternenblütig', ru: 'Звёзднокровный', id: 'Darah Bintang' },
    tagline: { en: 'Stardust Eyes & Arcane Pulse', 'zh-TW': '星塵血脈・靈視微光', 'zh-CN': '星尘血脉・灵视微光', ja: '星塵の瞳・魔力の微光', ko: '성진의 혈맥 · 영시의 미광', es: 'Ojos de Polvo Estelar', 'pt-BR': 'Olhos de Poeira Estelar', fr: 'Yeux de Poussière d’Étoile', de: 'Sternenstaub-Blick', ru: 'Звёздный отблеск', id: 'Mata Debu Bintang' },
    visibleTraits: {
      en: 'Silver-blue or violet-gold shimmer in the pupils, streaks of silver hair, and faint astral sigils on brow or collarbone.',
      'zh-TW': '瞳孔深處隱約流轉星塵般的銀藍或紫金微光，髮絲偶夾一縷銀白，眉心或鎖骨常帶有淡微星紋印記。',
      'zh-CN': '瞳孔深处隐约流转星尘般的银蓝或紫金微光，发丝偶夹一缕银白，眉心或锁骨常带有淡微星纹印记。',
      ja: '瞳の奥に銀青や紫金の星塵が揺らめき、銀色の筋髪と眉間や鎖骨の淡い星紋が特徴です。',
      ko: '눈동자에 은청색이나 자금색 성진이 감돌고 은발 가닥과 희미한 성문 인장이 있습니다.',
      es: 'Destellos azul plata en los ojos, mechones plateados y tenues marcas estelares.',
      'pt-BR': 'Brilho azul-prata nos olhos, mechas prateadas e marcas estelares sutis.',
      fr: 'Éclat bleu argenté dans les pupilles, mèches d’argent et discrets stigmates stellaires.',
      de: 'Silberblauer Schimmer in den Augen, silberne Strähnen und blasse Sternenmale.',
      ru: 'Серебристо-синее сияние в глазах, серебряная прядь и едва заметные звёздные знаки.',
      id: 'Kilau biru perak di pupil mata, helai rambut perak, dan tanda bintang samar.',
    },
    loreHint: {
      en: 'Born of mortal and astral-chanter bloodlines, keenly attuned to stars and magic yet able to blend in under a low hood.',
      'zh-TW': '人類或精靈與星界詠唱者血脈交織的後裔，對星象與魔力波動格外敏銳；整體輪廓仍接近常人，若刻意壓低兜帽或遮掩印記亦能低調融入人群。',
      'zh-CN': '人类或精灵与星界咏唱者血脉交织的后裔，对星象与魔力波动格外敏锐；整体轮廓仍接近常人，若刻意压低兜帽或遮掩印记亦能低调融入人群。',
      ja: '星界の詠唱者の血を引く後裔。星象と魔力の揺らぎに敏感でありながら、フードを深く被れば人混みにも溶け込めます。',
      ko: '성계 영창자의 혈맥이 섞인 후예로 별과 마력에 민감하지만, 두건을 눌러쓰면 조용히 섞여들 수 있습니다.',
      es: 'Descendientes de cantores astrales; sensibles a los astros pero capaces de pasar inadvertidos.',
      'pt-BR': 'Descendentes de cantores astrais; sensíveis aos astros e capazes de se disfarçar sob um capuz.',
      fr: 'Issus des chanteurs astraux, sensibles aux astres tout en pouvant se fondre dans la foule.',
      de: 'Nachfahren der Sternensänger, empfänglich für Magie und Sterne, doch unauffällig unter einer Kapuze.',
      ru: 'Потомки звёздных певцов, чуткие к магии и звёздам, но способные скрыться под капюшоном.',
      id: 'Keturunan pelantun astral yang peka terhadap bintang dan sihir, namun mudah membaur di balik kerudung.',
    },
  },
  狗: {
    name: { en: 'Dog', 'zh-TW': '狗', 'zh-CN': '狗', ja: '犬', ko: '개', es: 'Perro', 'pt-BR': 'Cão', fr: 'Chien', de: 'Hund', ru: 'Собака', id: 'Anjing' },
    tagline: { en: 'Keen-Scented Companion', 'zh-TW': '嗅覺敏銳・街巷犬隻', 'zh-CN': '嗅觉敏锐・街巷犬只', ja: '鋭い嗅覚・街角の犬', ko: '예민한 후각의 개', es: 'Perro de Olfato Agudo', 'pt-BR': 'Cão de Faro Aguçado', fr: 'Chien au Flair Vif', de: 'Wachsamer Hund', ru: 'Чуткий пёс', id: 'Anjing Pencium Tajam' },
    visibleTraits: {
      en: 'A sharp-nosed village or stray dog reacting instinctively through posture and tail.',
      'zh-TW': '穿梭於街巷或酒館門前的犬隻，嗅覺靈敏，會以搖尾、嗅聞或吠叫回應周遭動靜。',
      'zh-CN': '穿梭于街巷或酒馆门前的犬只，嗅觉灵敏，会以摇尾、嗅闻或吠叫回应周遭动静。',
      ja: '街角や酒場の前に現れる犬。鋭い嗅覚を持ち、尾を振ったり匂いを嗅いだりして反応します。',
      ko: '골목이나 선술집 앞을 오가는 개로, 꼬리를 흔들거나 냄새를 맡으며 본능적으로 반응합니다.',
      es: 'Un perro de aldea de olfato fino que reacciona por instinto.',
      'pt-BR': 'Um cão de faro aguçado que reage instintivamente.',
      fr: 'Un chien au flair fin réagissant d’instinct.',
      de: 'Ein wachsamer Hund mit feiner Nase.',
      ru: 'Дворовая собака с чутким нюхом.',
      id: 'Anjing desa berhidung tajam yang bereaksi secara naluriah.',
    },
    loreHint: {
      en: 'Non-speaking animal responding naturally without human speech.',
      'zh-TW': '不通人語的非智慧生物，僅以肢體與本能反應互動。',
      'zh-CN': '不通人语的非智慧生物，仅以肢体与本能反应互动。',
      ja: '人の言葉は話さず、仕草と本能で応じる動物です。',
      ko: '사람의 말을 하지 않으며 몸짓과 본능으로 반응하는 동물입니다.',
      es: 'Animal que responde con gestos e instinto sin hablar.',
      'pt-BR': 'Animal que reage por instinto sem fala humana.',
      fr: 'Animal réagissant par gestes sans parole humaine.',
      de: 'Tierisches Wesen ohne menschliche Sprache.',
      ru: 'Животное, не владеющее человеческой речью.',
      id: 'Hewan yang merespons secara naluriah tanpa bahasa manusia.',
    },
  },
  馬: {
    name: { en: 'Horse', 'zh-TW': '馬', 'zh-CN': '马', ja: '馬', ko: '말', es: 'Caballo', 'pt-BR': 'Cavalo', fr: 'Cheval', de: 'Pferd', ru: 'Лошадь', id: 'Kuda' },
    tagline: { en: 'Swift Steed', 'zh-TW': '健壯駿馬・行旅坐騎', 'zh-CN': '健壮骏马・行旅坐骑', ja: '健脚の駿馬', ko: '튼튼한 준마', es: 'Corcel Robusto', 'pt-BR': 'Corcel Vigoroso', fr: 'Coursier Robuste', de: 'Kräftiges Ross', ru: 'Выносливый конь', id: 'Kuda Tangguh' },
    visibleTraits: {
      en: 'A sturdy riding or draft horse with a glossy mane, reacting with snorts and hoofbeats.',
      'zh-TW': '繫於馬廄或驛道的乘騎與挽馬，性情或溫馴或烈性，以嘶鳴與踏蹄表達警覺。',
      'zh-CN': '系于马厩或驿道的乘骑与挽马，性情或温驯或烈性，以嘶鸣与踏蹄表达警觉。',
      ja: '厩舎や街道に繋がれた乗用・荷役馬。いななきや蹄の音で気配に応えます。',
      ko: '마구간이나 역참에 매인 말로, 울음소리와 발굽질로 경계를 표현합니다.',
      es: 'Un caballo robusto que reacciona con relinchos y cascos.',
      'pt-BR': 'Um cavalo vigoroso que reage com relinchos e cascos.',
      fr: 'Un cheval robuste réagissant par des hennissements.',
      de: 'Ein kräftiges Pferd, das mit Wiehern und Scharren reagiert.',
      ru: 'Выносливый конь, отзывающийся ржанием и топотом копыт.',
      id: 'Kuda tangguh yang merespons dengan ringkikan dan derap kaki.',
    },
    loreHint: {
      en: 'Non-speaking mount reacting through instinct and equine cues.',
      'zh-TW': '不通人語的乘騎動物，依天氣、氣味與旅人動作自然反應。',
      'zh-CN': '不通人语的乘骑动物，依天气、气味与旅人动作自然反应。',
      ja: '人の言葉は話さず、気配や動きに本能で応える馬です。',
      ko: '사람의 말을 하지 않으며 기척에 반응하는 말입니다.',
      es: 'Montura animal que reacciona sin habla humana.',
      'pt-BR': 'Montaria animal que reage sem fala humana.',
      fr: 'Monture animale réagissant sans parole.',
      de: 'Reittier ohne menschliche Sprache.',
      ru: 'Верховое животное без человеческой речи.',
      id: 'Hewan tunggangan yang bereaksi tanpa bahasa manusia.',
    },
  },
  野獸: {
    name: { en: 'Beast', 'zh-TW': '野獸', 'zh-CN': '野兽', ja: '獣', ko: '야수', es: 'Bestia', 'pt-BR': 'Fera', fr: 'Bête', de: 'Wildtier', ru: 'Зверь', id: 'Satwa Liar' },
    tagline: { en: 'Untamed Wild Creature', 'zh-TW': '荒野棲息・野性生物', 'zh-CN': '荒野栖息・野性生物', ja: '荒野の獣', ko: '황야의 야수', es: 'Criatura Salvaje', 'pt-BR': 'Criatura Selvagem', fr: 'Créature Sauvage', de: 'Wildes Tier', ru: 'Дикий зверь', id: 'Makhluk Liar' },
    visibleTraits: {
      en: 'An untamed wild animal guided by keen senses and survival instinct.',
      'zh-TW': '棲息於荒野或城鎮邊緣的非智慧動物與野獸，能依本能反應與互動，但不通人語。',
      'zh-CN': '栖息于荒野或城镇边缘的非智慧动物与野兽，能依本能反应与互动，但不通人语。',
      ja: '荒野や街外れに棲む野生の獣。鋭い感覚と本能で動きます。',
      ko: '황야나 마을 외곽에 서식하는 야생 동물로 본능에 따라 반응합니다.',
      es: 'Un animal salvaje guiado por sus sentidos e instinto.',
      'pt-BR': 'Um animal selvagem guiado pelos sentidos e instinto.',
      fr: 'Une bête sauvage guidée par ses sens et son instinct.',
      de: 'Ein wildes Tier, geleitet von Instinkt und scharfen Sinnen.',
      ru: 'Дикий зверь, ведомый инстинктом и острыми чувствами.',
      id: 'Satwa liar yang bergerak berdasarkan naluri dan indra tajam.',
    },
    loreHint: {
      en: 'Non-speaking wild creature interacting purely through body language.',
      'zh-TW': '不通人語的非智慧野獸，僅能透過警戒、威嚇、逃竄或親近等肢體反應互動。',
      'zh-CN': '不通人语的非智慧野兽，仅能通过警戒、威吓、逃窜或亲近等肢体反应互动。',
      ja: '人の言葉を話さず、警戒や威嚇など動物の仕草のみで反応します。',
      ko: '사람의 말을 하지 않으며 경계나 위협 같은 몸짓으로만 반응합니다.',
      es: 'Criatura salvaje sin habla que interactúa físicamente.',
      'pt-BR': 'Criatura selvagem sem fala que interage fisicamente.',
      fr: 'Créature sauvage sans parole interagissant physiquement.',
      de: 'Wildtier ohne Sprache, das körperlich reagiert.',
      ru: 'Дикое животное без речи, реагирующее лишь действиями.',
      id: 'Makhluk liar tanpa bahasa yang berinteraksi secara fisik.',
    },
  },
  飛禽: {
    name: { en: 'Bird / Avian', 'zh-TW': '飛禽', 'zh-CN': '飞禽', ja: '鳥類', ko: '조류', es: 'Ave', 'pt-BR': 'Ave', fr: 'Oiseau', de: 'Vogel', ru: 'Птица', id: 'Burung' },
    tagline: { en: 'Winged Creature', 'zh-TW': '羽翼生靈・飛禽', 'zh-CN': '羽翼生灵・飞禽', ja: '翼ある鳥類', ko: '날개 달린 새', es: 'Criatura Alada', 'pt-BR': 'Criatura Alada', fr: 'Créature Ailée', de: 'Geflügeltes Wesen', ru: 'Пернатое создание', id: 'Makhluk Bersayap' },
    visibleTraits: {
      en: 'A winged bird reacting with calls, ruffled feathers, and flight.',
      'zh-TW': '憑藉羽翼掠空的鳥類或猛禽，以鳴叫、振翅與盤旋回應周遭動靜。',
      'zh-CN': '凭借羽翼掠空的鸟类或猛禽，以鸣叫、振翅与盘旋回应周遭动静。',
      ja: '翼で空を舞う鳥類。鳴き声や羽ばたきで気配に応えます。',
      ko: '날개로 하늘을 나는 조류로 울음소리와 날갯짓으로 반응합니다.',
      es: 'Ave que reacciona con graznidos y aleteos.',
      'pt-BR': 'Ave que reage com pios e batidas de asas.',
      fr: 'Oiseau réagissant par des cris et battements d’ailes.',
      de: 'Vogel, der mit Rufen und Flügelschlägen reagiert.',
      ru: 'Птица, отзывающаяся криком и взмахом крыльев.',
      id: 'Burung bersayap yang bereaksi dengan kicauan dan kepakan.',
    },
    loreHint: {
      en: 'Non-speaking winged creature guided by avian instincts.',
      'zh-TW': '不通人語的鳥類生物，依本能鳴叫、啄食或振翅飛離。',
      'zh-CN': '不通人语的鸟类生物，依本能鸣叫、啄食或振翅飞离。',
      ja: '人の言葉を話さず、鳥の本能で振る舞います。',
      ko: '사람의 말을 하지 않으며 새의 본능으로 반응합니다.',
      es: 'Criatura alada guiada por el instinto.',
      'pt-BR': 'Criatura alada guiada pelo instinto.',
      fr: 'Créature ailée guidée par son instinct.',
      de: 'Geflügeltes Tier, geleitet vom Instinkt.',
      ru: 'Пернатое существо, ведомое инстинктом.',
      id: 'Makhluk bersayap yang digerakkan naluri.',
    },
  },
  巨龍: {
    name: { en: 'Dragon', 'zh-TW': '巨龍', 'zh-CN': '巨龙', ja: 'ドラゴン', ko: '드래곤', es: 'Dragón', 'pt-BR': 'Dragão', fr: 'Dragon', de: 'Drache', ru: 'Дракон', id: 'Naga' },
    tagline: { en: 'Colossal Scaled Beast', 'zh-TW': '威壓巨翼・巨龍', 'zh-CN': '威压巨翼・巨龙', ja: '圧倒的威容の巨竜', ko: '압도적 위압의 거룡', es: 'Bestia Alada Colosal', 'pt-BR': 'Fera Alada Colossal', fr: 'Bête Écailleuse Colosse', de: 'Kolossales Schuppentier', ru: 'Крылатый исполин', id: 'Naga Raksasa' },
    visibleTraits: {
      en: 'An immense scaled dragon radiating crushing physical presence.',
      'zh-TW': '披覆厚重龍鱗與巨翼的龐然巨龍，每一次吐息與踏步皆伴隨駭人威壓。',
      'zh-CN': '披覆厚重龙鳞与巨翼的庞然巨龙，每一次吐息与踏步皆伴随骇人威压。',
      ja: '重厚な鱗と巨大な翼を備え、圧倒的な威圧感を放つ巨竜。',
      ko: '두터운 비늘과 거대한 날개를 지닌 압도적인 위압의 거룡입니다.',
      es: 'Inmenso dragón escamado de presencia imponente.',
      'pt-BR': 'Imenso dragão escamado de presença esmagadora.',
      fr: 'Immense dragon écailleux à la présence écrasante.',
      de: 'Gewaltiger geschuppter Drache von erdrückender Präsenz.',
      ru: 'Огромный чешуйчатый дракон, излучающий сокрушительную мощь.',
      id: 'Naga bersisik raksasa yang memancarkan tekanan menggentarkan.',
    },
    loreHint: {
      en: 'Apex scaled predator whose physical size commands fear.',
      'zh-TW': '體型龐大、鱗甲堅硬的頂級掠食生物，本身的存在即是強大物理威脅。',
      'zh-CN': '体型庞大、鳞甲坚硬的顶级掠食生物，本身的存在即是强大物理威胁。',
      ja: 'その巨体と硬い鱗自体が脅威となる頂点の生き物。',
      ko: '거대한 체구와 단단한 비늘 자체가 위협이 되는 정점의 생물입니다.',
      es: 'Depredador supremo cuya envergadura impone temor.',
      'pt-BR': 'Predador supremo cuja dimensão impõe temor.',
      fr: 'Prédateur suprême dont la taille impose la crainte.',
      de: 'Spitzenprädator, dessen schiere Größe Furcht einflößt.',
      ru: 'Верховный хищник, внушающий страх одними размерами.',
      id: 'Predator puncak bersisik yang ukurannya menebar ketakutan.',
    },
  },
}

const PRESET_LOCATIONS: TermTable = {
  港邊酒館: { en: 'Harbor Tavern', 'zh-TW': '港邊酒館', 'zh-CN': '港边酒馆', ja: '港の酒場', ko: '항구 선술집', es: 'Taberna del Puerto', 'pt-BR': 'Taverna do Porto', fr: 'Taverne du Port', de: 'Hafentaverne', ru: 'Портовая таверна', id: 'Kedai Pelabuhan' },
  迷霧森林: { en: 'Misty Forest', 'zh-TW': '迷霧森林', 'zh-CN': '迷雾森林', ja: '霧の森', ko: '안개 숲', es: 'Bosque Brumoso', 'pt-BR': 'Floresta Nebulosa', fr: 'Forêt Brumeuse', de: 'Nebelwald', ru: 'Туманный лес', id: 'Hutan Berkabut' },
  迷霧精靈林: { en: 'Misty Elven Woods', 'zh-TW': '迷霧精靈林', 'zh-CN': '迷雾精灵林', ja: '霧のエルフの森', ko: '안개 엘프 숲', es: 'Bosque Élfico Brumoso', 'pt-BR': 'Bosque Élfico Nebuloso', fr: 'Bois Elfique Brumeux', de: 'Nebeliger Elfenwald', ru: 'Туманный эльфийский лес', id: 'Hutan Elf Berkabut' },
  王都魔法塔: { en: 'Capital Arcane Tower', 'zh-TW': '王都魔法塔', 'zh-CN': '王都魔法塔', ja: '王都の魔法塔', ko: '왕도 마법탑', es: 'Torre Arcana Capital', 'pt-BR': 'Torre Arcana da Capital', fr: 'Tour Arcanique Royale', de: 'Magierturm der Hauptstadt', ru: 'Столичная башня магии', id: 'Menara Sihir Ibu Kota' },
  新農場: { en: 'New Farmstead', 'zh-TW': '新農場', 'zh-CN': '新农场', ja: '新しい農場', ko: '새 농장', es: 'Granja Nueva', 'pt-BR': 'Nova Fazenda', fr: 'Nouvelle Ferme', de: 'Neuer Bauernhof', ru: 'Новая ферма', id: 'Ladang Baru' },
  鐵匠鋪: { en: 'Blacksmith Forge', 'zh-TW': '鐵匠鋪', 'zh-CN': '铁匠铺', ja: '鍛冶屋', ko: '대장간', es: 'Herrería', 'pt-BR': 'Ferraria', fr: 'Forge', de: 'Schmiede', ru: 'Кузница', id: 'Pandai Besi' },
}

const ATMOSPHERES: TermTable = {
  溫暖熱鬧: { en: 'Warm & Lively', 'zh-TW': '溫暖熱鬧', 'zh-CN': '温暖热闹', ja: '温かく賑やか', ko: '따뜻하고 활기참', es: 'Cálido y Animado', 'pt-BR': 'Acolhedor e Animado', fr: 'Chaleureux et Animé', de: 'Warm & Lebhaft', ru: 'Тепло и оживлённо', id: 'Hangat & Ramai' },
  '微風滲入酒館，眾人拉緊斗篷': { en: 'A cool draft slips inside; travelers draw their cloaks tighter', 'zh-TW': '微風滲入酒館，眾人拉緊斗篷', 'zh-CN': '微风渗入酒馆，众人拉紧斗篷', ja: '冷たい風が吹き込み、旅人たちが外套をかき合わせる', ko: '서늘한 바람이 스며들어 여행자들이 망토를 여밉니다', es: 'Una brisa fría se cuela en la taberna', 'pt-BR': 'Uma brisa fria entra na taverna', fr: 'Un courant frais traverse la taverne', de: 'Ein kühler Windzug streicht durch die Taverne', ru: 'Прохладный ветер проникает в таверну', id: 'Angin sejuk berembus masuk ke kedai' },
  '窗外雷聲滾滾，魔力隱隱躁動': { en: 'Thunder rolls outside as ambient magic stirs', 'zh-TW': '窗外雷聲滾滾，魔力隱隱躁動', 'zh-CN': '窗外雷声滚滚，魔力隐隐躁动', ja: '窓外に雷鳴が轟き、魔力が微かにざわめく', ko: '창밖에 천둥이 울리고 마력이 술렁입니다', es: 'Truenos retumban afuera mientras la magia se agita', 'pt-BR': 'Trovões ecoam lá fora enquanto a magia se agita', fr: 'Le tonnerre gronde tandis que la magie frémit', de: 'Draußen grollt Donner, während Magie unruhig pulsiert', ru: 'За окном гремит гром, и в воздухе дрожит магия', id: 'Guntur bergemuruh di luar sementara sihir bergejolak' },
  爐火暖意流轉: { en: 'Hearthfire warmth flows across the room', 'zh-TW': '爐火暖意流轉', 'zh-CN': '炉火暖意流转', ja: '炉の温もりが部屋に満ちる', ko: '난로의 온기가 감돕니다', es: 'El calor de la chimenea llena la sala', 'pt-BR': 'O calor da lareira envolve o salão', fr: 'La chaleur de l’âtre emplit la salle', de: 'Gemütliche Herdwärme erfüllt den Raum', ru: 'Тепло очага разливается по залу', id: 'Kehangatan perapian mengalir memenuhi ruangan' },
}

const NPCS_LOCALIZED: Record<string, { name: LocaleDict; bio: LocaleDict }> = {
  'npc-innkeeper': {
    name: { en: 'Innkeeper · Irene', 'zh-TW': '老闆娘・艾琳', 'zh-CN': '老板娘・艾琳', ja: '女将・アイリーン', ko: '여주인 · 아이린', es: 'Posadera · Irene', 'pt-BR': 'Estalajadeira · Irene', fr: 'Aubergiste · Irène', de: 'Wirtin · Irene', ru: 'Хозяйка · Ирен', id: 'Pemilik Kedai · Irene' },
    bio: {
      en: 'A warm, capable tavern hostess wearing a clean linen apron.',
      'zh-TW': '繫著亞麻圍裙、神色溫暖幹練的酒館女主人。',
      'zh-CN': '系着亚麻围裙、神色温暖干练的酒馆女主人。',
      ja: '麻のエプロンを掛け、温かく頼もしげな佇まいの酒場の女将。',
      ko: '아마 앞치마를 두르고 따뜻하면서도 다부진 인상을 주는 선술집 여주인.',
      es: 'Anfitriona de taberna de semblante cálido y capaz con delantal de lino.',
      'pt-BR': 'Anfitriã de taverna de porte acolhedor vestindo avental de linho.',
      fr: 'Hôtesse de taverne à l’air chaleureux et assuré, vêtue d’un tablier de lin.',
      de: 'Warmherzige, tatkräftige Schankwirtin in einer schlichten Leinenschürze.',
      ru: 'Радушная хозяйка таверны в льняном переднике.',
      id: 'Tuan rumah kedai berwajah ramah yang mengenakan celemek linen.',
    },
  },
  'npc-knight': {
    name: { en: 'Wandering Blade · Raine', 'zh-TW': '流浪劍士・雷恩', 'zh-CN': '流浪剑士・雷恩', ja: '流浪の剣士・レイン', ko: '방랑 검사 · 레인', es: 'Espadachín Errante · Raine', 'pt-BR': 'Espadachim Errante · Raine', fr: 'Épéiste Errant · Raine', de: 'Wandernder Schwertkämpfer · Raine', ru: 'Странствующий мечник · Рейн', id: 'Pendekar Pengembara · Raine' },
    bio: {
      en: 'A half-elf traveler in a deep-blue cloak with a faintly glowing sword at the waist.',
      'zh-TW': '身披深藍旅袍、腰佩微光符文長劍的半精靈劍士。',
      'zh-CN': '身披深蓝旅袍、腰佩微光符文长剑的半精灵剑士。',
      ja: '深い藍の旅マントを羽織り、淡く光る長剣を腰に帯びたハーフエルフ。',
      ko: '짙은 푸른 망토를 걸치고 허리에 은은히 빛나는 장검을 찬 하프엘프.',
      es: 'Semielfo de capa azul oscuro con una espada tenuemente luminosa al cinto.',
      'pt-BR': 'Meio-elfo de manto azul-escuro com uma espada de brilho suave à cintura.',
      fr: 'Demi-elfe en manteau bleu nuit portant une longue épée à lueur pâle.',
      de: 'Halbelf im tiefblauen Reisemantel mit schwach schimmerndem Langschwert.',
      ru: 'Полуэльф в тёмно-синем плаще с тускло мерцающим мечом на поясе.',
      id: 'Setengah elf berjubah biru tua dengan pedang panjang berpendar lembut.',
    },
  },
}

const KNOWLEDGE_CATEGORIES: TermTable = {
  identity: { en: 'Identity / Title', 'zh-TW': '身分／稱號', 'zh-CN': '身份／称号', ja: '素性・称号', ko: '신분/칭호', es: 'Identidad', 'pt-BR': 'Identidade', fr: 'Identité', de: 'Identität', ru: 'Личность', id: 'Identitas' },
  skill: { en: 'Skill / Magic', 'zh-TW': '武技／魔法', 'zh-CN': '武技／魔法', ja: '武技・魔法', ko: '기술/마법', es: 'Habilidad', 'pt-BR': 'Habilidade', fr: 'Compétence', de: 'Fähigkeit', ru: 'Навык', id: 'Kemampuan' },
  passive: { en: 'Passive Trait', 'zh-TW': '被動特質', 'zh-CN': '被动特质', ja: '特性・体質', ko: '패시브 특성', es: 'Rasgo Pasivo', 'pt-BR': 'Traço Passivo', fr: 'Trait Passif', de: 'Passiv', ru: 'Черта', id: 'Sifat Pasif' },
  equipment: { en: 'Gear / Item', 'zh-TW': '物品／裝備', 'zh-CN': '物品／装备', ja: '装備・所持品', ko: '장비/물품', es: 'Equipo', 'pt-BR': 'Equipamento', fr: 'Équipement', de: 'Ausrüstung', ru: 'Снаряжение', id: 'Perlengkapan' },
  story: { en: 'Backstory', 'zh-TW': '背景故事', 'zh-CN': '背景故事', ja: '経歴・物語', ko: '배경 이야기', es: 'Historia', 'pt-BR': 'História', fr: 'Histoire', de: 'Hintergrund', ru: 'История', id: 'Kisah' },
  suspicion: { en: 'Suspicion', 'zh-TW': '懷疑／矛盾', 'zh-CN': '怀疑／矛盾', ja: '疑惑・矛盾', ko: '의심/모순', es: 'Sospecha', 'pt-BR': 'Suspeita', fr: 'Soupçon', de: 'Verdacht', ru: 'Подозрение', id: 'Kecurigaan' },
}

const KNOWLEDGE_SOURCES: TermTable = {
  self_disclosed: { en: 'Told in person', 'zh-TW': '本人親口告知', 'zh-CN': '本人亲口告知', ja: '本人の口から聞いた', ko: '본인이 직접 말함', es: 'Contado en persona', 'pt-BR': 'Dito pessoalmente', fr: 'Révélé en personne', de: 'Persönlich erzählt', ru: 'Сказано лично', id: 'Diceritakan langsung' },
  heard_from_player: { en: 'Heard from traveler', 'zh-TW': '玩家轉述', 'zh-CN': '玩家转述', ja: '旅人からの伝聞', ko: '다른 여행자 전언', es: 'Oído de otro viajero', 'pt-BR': 'Ouvido de viajante', fr: 'Appris d’un voyageur', de: 'Von Reisendem gehört', ru: 'Услышано от путника', id: 'Kabar dari pengelana' },
  heard_from_npc: { en: 'Heard from NPC', 'zh-TW': 'NPC 轉述', 'zh-CN': 'NPC 转述', ja: 'NPCからの伝聞', ko: 'NPC의 전언', es: 'Oído de otro PNJ', 'pt-BR': 'Ouvido de NPC', fr: 'Appris d’un PNJ', de: 'Von NSC gehört', ru: 'Услышано от НИП', id: 'Kabar dari NPC' },
  observed: { en: 'Witnessed', 'zh-TW': '現場目擊', 'zh-CN': '现场目击', ja: 'その場で目撃', ko: '현장에서 목격', es: 'Presenciado', 'pt-BR': 'Presenciado', fr: 'Observé sur place', de: 'Beobachtet', ru: 'Увидено лично', id: 'Disaksikan langsung' },
}

const CARD_FIELDS: TermTable = {
  name: { en: 'Name', 'zh-TW': '稱呼', 'zh-CN': '称呼', ja: '名', ko: '이름', es: 'Nombre', 'pt-BR': 'Nome', fr: 'Nom', de: 'Name', ru: 'Имя', id: 'Nama' },
  names: { en: 'Name', 'zh-TW': '稱呼', 'zh-CN': '称呼', ja: '名', ko: '이름', es: 'Nombre', 'pt-BR': 'Nome', fr: 'Nom', de: 'Name', ru: 'Имя', id: 'Nama' },
  origin: { en: 'Origin', 'zh-TW': '身分', 'zh-CN': '身份', ja: '出自', ko: '출신', es: 'Origen', 'pt-BR': 'Origem', fr: 'Origine', de: 'Herkunft', ru: 'Происхождение', id: 'Asal' },
  origins: { en: 'Origin', 'zh-TW': '身分', 'zh-CN': '身份', ja: '出自', ko: '출신', es: 'Origen', 'pt-BR': 'Origem', fr: 'Origine', de: 'Herkunft', ru: 'Происхождение', id: 'Asal' },
  titles: { en: 'Title', 'zh-TW': '稱號', 'zh-CN': '称号', ja: '称号', ko: '칭호', es: 'Título', 'pt-BR': 'Título', fr: 'Titre', de: 'Titel', ru: 'Титул', id: 'Gelar' },
  skills: { en: 'Skill', 'zh-TW': '能力', 'zh-CN': '能力', ja: '技能', ko: '능력', es: 'Habilidad', 'pt-BR': 'Habilidade', fr: 'Talent', de: 'Fähigkeit', ru: 'Навык', id: 'Keahlian' },
  passives: { en: 'Trait', 'zh-TW': '特質', 'zh-CN': '特质', ja: '特性', ko: '특성', es: 'Rasgo', 'pt-BR': 'Traço', fr: 'Trait', de: 'Merkmal', ru: 'Черта', id: 'Sifat' },
  items: { en: 'Satchel', 'zh-TW': '行囊', 'zh-CN': '行囊', ja: '所持品', ko: '소지품', es: 'Morral', 'pt-BR': 'Mochila', fr: 'Besace', de: 'Gepäck', ru: 'Сумка', id: 'Tas' },
  visible_equipment: { en: 'Gear', 'zh-TW': '裝備', 'zh-CN': '装备', ja: '装備', ko: '장비', es: 'Equipo', 'pt-BR': 'Equipamento', fr: 'Équipement', de: 'Ausrüstung', ru: 'Снаряжение', id: 'Perlengkapan' },
}

const NAMELESS_TRAVELER: LocaleDict = {
  en: 'Nameless Traveler',
  'zh-TW': '無名旅人',
  'zh-CN': '无名旅人',
  ja: '名もなき旅人',
  ko: '이름 없는 여행자',
  es: 'Viajero Sin Nombre',
  'pt-BR': 'Viajante Sem Nome',
  fr: 'Voyageur Sans Nom',
  de: 'Namenloser Reisender',
  ru: 'Безымянный путник',
  id: 'Pengelana Tanpa Nama',
}

const ORIGIN_TRAVELER: LocaleDict = {
  en: 'Traveler',
  'zh-TW': '旅人',
  'zh-CN': '旅人',
  ja: '旅人',
  ko: '여행자',
  es: 'Viajero',
  'pt-BR': 'Viajante',
  fr: 'Voyageur',
  de: 'Reisender',
  ru: 'Путник',
  id: 'Pengelana',
}

function lookup(table: TermTable, key: string | undefined | null, locale: SupportedLocale): string {
  const k = typeof key === 'string' ? key.trim() : ''
  if (!k) return ''
  return table[k]?.[locale] ?? k
}

export function translateWeather(raw: string | undefined | null, locale: SupportedLocale): string {
  return lookup(WEATHERS, raw, locale)
}

export function translateTimeOfDay(raw: string | undefined | null, locale: SupportedLocale): string {
  return lookup(TIMES_OF_DAY, raw, locale)
}

export function translateSeason(raw: string | undefined | null, locale: SupportedLocale): string {
  return lookup(SEASONS, raw, locale)
}

export function translateCreationPeriod(raw: string, locale: SupportedLocale): string {
  return lookup(PERIODS, raw, locale)
}

export function normalizeGenderKey(raw: string | undefined | null): string {
  const k = (raw || '').trim()
  if (!k) return '未指定'
  return GENDER_ALIASES[k.toLowerCase()] ?? GENDER_ALIASES[k] ?? k
}

export function translateGender(raw: string | undefined | null, locale: SupportedLocale): string {
  return lookup(GENDERS, normalizeGenderKey(raw), locale)
}

export function normalizeBodyTypeKey(raw: string | undefined | null): string {
  const k = (raw || '').trim()
  if (!k) return '一般體型'
  return BODY_TYPE_ALIASES[k.toLowerCase()] ?? BODY_TYPE_ALIASES[k] ?? k
}

export function translateBodyType(raw: string | undefined | null, locale: SupportedLocale): string {
  return lookup(BODY_TYPES, normalizeBodyTypeKey(raw), locale)
}

export function translateAppearanceLabel(key: string, locale: SupportedLocale): string {
  return lookup(APPEARANCE_LABELS, key, locale)
}

export function translateAppearanceNotes(
  keyOrNotes: string | undefined | null,
  locale: SupportedLocale,
  translations?: Record<string, string> | null,
): string {
  const k = (keyOrNotes || '').trim()
  if (translations && translations[locale]?.trim()) {
    return translations[locale].trim()
  }
  if (k && APPEARANCE_NOTES[k]) {
    return APPEARANCE_NOTES[k][locale]
  }
  if (!k || k === '一般長相') {
    return APPEARANCE_NOTES.ordinary[locale]
  }
  for (const dict of Object.values(APPEARANCE_NOTES)) {
    if (dict['zh-TW'] === k) {
      return dict[locale]
    }
  }
  if (translations?.en?.trim() && locale === 'en') {
    return translations.en.trim()
  }
  return k
}

export function translateEquipment(raw: string, locale: SupportedLocale): string {
  return lookup(EQUIPMENTS, raw, locale)
}

export function translateOrigin(raw: string, locale: SupportedLocale): string {
  const k = raw.trim()
  if (k === '旅人' || k.toLowerCase() === 'traveler') {
    return ORIGIN_TRAVELER[locale]
  }
  return raw
}

export function translateCharacterName(raw: string | undefined | null, locale: SupportedLocale): string {
  const k = (raw || '').trim()
  if (!k || k === '無名旅人' || k === 'nameless_traveler') {
    return NAMELESS_TRAVELER[locale]
  }
  return k
}

const RACE_ALIASES: Record<string, string> = {
  犬類: '狗',
  犬: '狗',
  dog: '狗',
  canine: '狗',
  馬匹: '馬',
  horse: '馬',
  beast: '野獸',
  bird: '飛禽',
  avian: '飛禽',
  鳥類: '飛禽',
  dragon: '巨龍',
  human: '人類',
  elf: '精靈',
  'half-elf': '半精靈',
  'half elf': '半精靈',
  dwarf: '矮人',
  orc: '獸人',
  dragonborn: '龍裔',
  starborn: '星詠混血',
}

export function translateRaceInfo(
  race: string | undefined | null,
  locale: SupportedLocale,
  worldRaces?: Array<{ key: string; label: string; translations?: Record<string, string>; public_description?: string }>,
): { name: string; tagline: string; visibleTraits: string; loreHint: string } {
  const raw = (race || '人類').trim()
  const k = RACE_ALIASES[raw.toLowerCase()] ?? RACE_ALIASES[raw] ?? raw
  const entry = RACES_LOCALIZED[k]
  if (entry) {
    return {
      name: entry.name[locale],
      tagline: entry.tagline[locale],
      visibleTraits: entry.visibleTraits[locale],
      loreHint: entry.loreHint[locale],
    }
  }
  const matchedDynamic = worldRaces?.find(
    (r) => r.label === k || r.key === k || Object.values(r.translations ?? {}).some((t) => t === k),
  )
  if (matchedDynamic) {
    const localizedName = matchedDynamic.translations?.[locale]?.trim() || matchedDynamic.label || k
    const desc = matchedDynamic.public_description?.trim() || localizedName
    return {
      name: localizedName,
      tagline: locale === 'en' ? 'World Lineage' : '世界新興血脈',
      visibleTraits: desc,
      loreHint: desc,
    }
  }
  const fallback = RACES_LOCALIZED['人類']!
  return {
    name: fallback.name[locale],
    tagline: fallback.tagline[locale],
    visibleTraits: fallback.visibleTraits[locale],
    loreHint: fallback.loreHint[locale],
  }
}

export function translateLocationDisplay(
  location: string | undefined | null,
  locale: SupportedLocale,
  translations?: Record<string, string> | null,
): string {
  const raw = (location || '').trim()
  if (!raw) return ''
  if (PRESET_LOCATIONS[raw]) {
    return PRESET_LOCATIONS[raw][locale]
  }
  const translated = translations?.[locale]?.trim()
  if (translated && translated.toLowerCase() !== raw.toLowerCase()) {
    return `${raw} (${translated})`
  }
  return raw
}

export function translateAtmosphere(raw: string | undefined | null, locale: SupportedLocale): string {
  return lookup(ATMOSPHERES, raw, locale)
}

export function translateNpcInfo(
  id: string,
  fallback: {
    name: string
    canonicalName?: string
    translations?: Record<string, string> | null
    race?: string
    bio: string
    appearanceTranslations?: Record<string, string> | null
  },
  locale: SupportedLocale,
  worldRaces?: Array<{ key: string; label: string; translations?: Record<string, string>; public_description?: string }>,
): { name: string; race: string; bio: string } {
  const entry = NPCS_LOCALIZED[id]
  const localizedRace = translateRaceInfo(fallback.race, locale, worldRaces).name
  const fromBackend = fallback.translations?.[locale]?.trim()
  const canonicalFallback = locale === 'en' ? fallback.canonicalName?.trim() : undefined
  const resolvedName = fromBackend || canonicalFallback || entry?.name[locale] || fallback.name
  const appFromBackend = fallback.appearanceTranslations?.[locale]?.trim()
  const fallbackBioTrim = fallback.bio.trim()
  const baseBioZh = entry?.bio['zh-TW']?.trim() ?? ''
  const isBaselineKnownBio =
    !fallbackBioTrim ||
    (baseBioZh !== '' && fallbackBioTrim.replace(/。$/, '') === baseBioZh.replace(/。$/, ''))
  const resolvedBio =
    appFromBackend ||
    (isBaselineKnownBio ? entry?.bio[locale] : undefined) ||
    fallback.bio ||
    entry?.bio[locale] ||
    ''
  return {
    name: resolvedName,
    race: localizedRace,
    bio: resolvedBio,
  }
}

export function translateKnowledgeCategory(cat: string, locale: SupportedLocale): string {
  return lookup(KNOWLEDGE_CATEGORIES, cat, locale)
}

export function translateKnowledgeSource(src: string, locale: SupportedLocale): string {
  return lookup(KNOWLEDGE_SOURCES, src, locale)
}

const LOCATION_STATUSES: TermTable = {
  burning: {
    en: 'Engulfed in Flames',
    'zh-TW': '火勢蔓延中',
    'zh-CN': '火势蔓延中',
    ja: '炎上中',
    ko: '화염에 휩싸임',
    es: 'En Llamas',
    'pt-BR': 'Em Chamas',
    fr: 'En Flammes',
    de: 'In Flammen',
    ru: 'В огне',
    id: 'Terbakar Hebat',
  },
  ruins: {
    en: 'Charred Ruins',
    'zh-TW': '焦黑廢墟',
    'zh-CN': '焦黑废墟',
    ja: '黒焦げの廃墟',
    ko: '검게 탄 폐허',
    es: 'Ruinas Calcinadas',
    'pt-BR': 'Ruínas Carbonizadas',
    fr: 'Ruines Calcinées',
    de: 'Verkohlte Ruinen',
    ru: 'Обугленные руины',
    id: 'Reruntuhan Hangus',
  },
  rebuilding: {
    en: 'Rebuilding',
    'zh-TW': '重建中',
    'zh-CN': '重建中',
    ja: '再建中',
    ko: '재건 중',
    es: 'En Reconstrucción',
    'pt-BR': 'Em Reconstrução',
    fr: 'En Reconstruction',
    de: 'Im Wiederaufbau',
    ru: 'Восстанавливается',
    id: 'Sedang Dibangun Ulang',
  },
  rebuilt: {
    en: 'Newly Rebuilt',
    'zh-TW': '重建落成',
    'zh-CN': '重建落成',
    ja: '再建完了',
    ko: '재건 완료',
    es: 'Recién Reconstruido',
    'pt-BR': 'Recém-Reconstruído',
    fr: 'Fraîchement Reconstruit',
    de: 'Neu Aufgebaut',
    ru: 'Отстроено заново',
    id: 'Baru Dibangun Ulang',
  },
  destroyed: {
    en: 'Destroyed',
    'zh-TW': '已毀損',
    'zh-CN': '已毁损',
    ja: '崩壊済み',
    ko: '파괴됨',
    es: 'Destruido',
    'pt-BR': 'Destruído',
    fr: 'Détruit',
    de: 'Zerstört',
    ru: 'Разрушено',
    id: 'Hancur',
  },
}

export function translateLocationStatus(status: string | undefined | null, locale: SupportedLocale): string {
  const key = (status || '').trim().toLowerCase()
  if (!key || key === 'intact' || key === 'active') return ''
  return LOCATION_STATUSES[key]?.[locale] ?? ''
}

const INTACT_LOCATION_CONDITION: LocaleDict = {
  en: 'Intact',
  'zh-TW': '完好無損',
  'zh-CN': '完好无损',
  ja: '無傷・平穏',
  ko: '온전함',
  es: 'Intacto',
  'pt-BR': 'Intacto',
  fr: 'Intact',
  de: 'Unversehrt',
  ru: 'Целое',
  id: 'Utuh',
}

export function translateSceneCondition(status: string | undefined | null, locale: SupportedLocale): string {
  const key = (status || '').trim().toLowerCase()
  if (!key || key === 'intact' || key === 'active') {
    return INTACT_LOCATION_CONDITION[locale] ?? INTACT_LOCATION_CONDITION.en
  }
  return LOCATION_STATUSES[key]?.[locale] ?? status ?? ''
}

const NPC_RELATIONSHIP_LABELS: TermTable = {
  stranger: { en: 'Stranger', 'zh-TW': '陌生人', 'zh-CN': '陌生人', ja: '初対面', ko: '낯선 이', es: 'Desconocido', 'pt-BR': 'Desconhecido', fr: 'Inconnu', de: 'Fremder', ru: 'Незнакомец', id: 'Orang Asing' },
  acquainted: { en: 'Acquainted', 'zh-TW': '舊識', 'zh-CN': '旧识', ja: '顔見知り', ko: '아는 사이', es: 'Conocido', 'pt-BR': 'Conhecido', fr: 'Connaissance', de: 'Bekannter', ru: 'Знакомый', id: 'Kenalan' },
  friendly: { en: 'Friendly', 'zh-TW': '友人', 'zh-CN': '友人', ja: '友人', ko: '친구', es: 'Amistoso', 'pt-BR': 'Amigável', fr: 'Amical', de: 'Freundlich', ru: 'Дружелюбный', id: 'Ramah' },
  trusted: { en: 'Trusted', 'zh-TW': '深交摯友', 'zh-CN': '深交挚友', ja: '親しい間柄', ko: '신뢰하는 벗', es: 'De confianza', 'pt-BR': 'De confiança', fr: 'Proche de confiance', de: 'Vertrauter', ru: 'Близкий друг', id: 'Terpercaya' },
  hostile: { en: 'Hostile', 'zh-TW': '敵對宿敵', 'zh-CN': '敌对宿敌', ja: '敵対', ko: '적대적', es: 'Hostil', 'pt-BR': 'Hostil', fr: 'Hostile', de: 'Feindselig', ru: 'Враждебный', id: 'Bermusuhan' },
}

const NPC_RELATIONSHIP_ALIASES: Record<string, string> = {
  stranger: 'stranger',
  陌生人: 'stranger',
  初見陌生人: 'stranger',
  acquainted: 'acquainted',
  met: 'acquainted',
  舊識: 'acquainted',
  旧识: 'acquainted',
  '認識／點頭之交': 'acquainted',
  friendly: 'friendly',
  familiar: 'friendly',
  友人: 'friendly',
  '友善／老朋友': 'friendly',
  trusted: 'trusted',
  close: 'trusted',
  深交摯友: 'trusted',
  深交挚友: 'trusted',
  '摯友／親人／密友': 'trusted',
  hostile: 'hostile',
  敵對宿敵: 'hostile',
  敌对宿敌: 'hostile',
  '敵對／宿敵': 'hostile',
}

export function translateNpcRelationship(raw: string | undefined | null, locale: SupportedLocale): string {
  const k = (raw || '').trim()
  if (!k) return NPC_RELATIONSHIP_LABELS.stranger![locale] ?? NPC_RELATIONSHIP_LABELS.stranger!.en
  const norm = NPC_RELATIONSHIP_ALIASES[k.toLowerCase()] ?? NPC_RELATIONSHIP_ALIASES[k]
  if (norm && NPC_RELATIONSHIP_LABELS[norm]) {
    return NPC_RELATIONSHIP_LABELS[norm]![locale] ?? NPC_RELATIONSHIP_LABELS[norm]!.en
  }
  return k
}

export function translateSceneObjectName(
  obj: { name: string; translations?: Record<string, string> },
  locale: SupportedLocale,
): string {
  const tr = obj.translations?.[locale]?.trim()
  if (tr) return tr
  const en = obj.translations?.en?.trim()
  if (locale === 'en' && en) return en
  return obj.name
}

export function translateCardField(field: string, locale: SupportedLocale): string {
  return lookup(CARD_FIELDS, field, locale)
}

const IMPRESSION_HEADINGS: LocaleDict = {
  en: 'First-Glance Bearing',
  'zh-TW': '旁人眼中的第一印象',
  'zh-CN': '旁人眼中的第一印象',
  ja: '周囲に与える第一印象',
  ko: '타인이 느끼는 첫인상',
  es: 'Primera Impresión',
  'pt-BR': 'Primeira Impressão',
  fr: 'Première Impression',
  de: 'Erster Eindruck',
  ru: 'Первое впечатление',
  id: 'Kesan Pertama',
}

const NARRATIVE_IMPRESSION_LABELS: TermTable = {
  striking: {
    en: 'Captivating features that linger in memory',
    'zh-TW': '姿容出眾，令往來目光不由自主駐足',
    'zh-CN': '姿容出众，令往来目光不由自主驻足',
    ja: '行き交う人々の視線を惹く際立った容姿',
    ko: '오가는 시선을 자연스레 붙드는 빼어난 풍모',
    es: 'Rasgos llamativos que atraen las miradas',
    'pt-BR': 'Traços marcantes que atraem olhares',
    fr: 'Traits saisissants qui retiennent les regards',
    de: 'Anziehende Erscheinung, die Blicke auf sich zieht',
    ru: 'Запоминающийся облик, притягивающий взгляды',
    id: 'Paras memikat yang mudah menarik perhatian',
  },
  graceful: {
    en: 'Poised and pleasant presence',
    'zh-TW': '眉目清雅，舉手投足舒展從容',
    'zh-CN': '眉目清雅，举手投足舒展从容',
    ja: '端正で落ち着いた品のある雰囲気',
    ko: '단정하고 차분한 호감을 주는 인상',
    es: 'Porte elegante y presencia agradable',
    'pt-BR': 'Postura elegante e presença agradável',
    fr: 'Maintien gracieux et présence agréable',
    de: 'Anmutiges und angenehmes Auftreten',
    ru: 'Изящная осанка и приятный вид',
    id: 'Pembawaan anggun dan menyenangkan',
  },
  dusty: {
    en: 'Dust-stained from long roads',
    'zh-TW': '衣衫染塵，透著長途跋涉的風霜',
    'zh-CN': '衣衫染尘，透着长途跋涉的风霜',
    ja: '長旅の埃を纏った控えめな佇まい',
    ko: '긴 여정의 먼지가 배어 있는 소박한 차림',
    es: 'Cubierto del polvo de largos caminos',
    'pt-BR': 'Marcado pela poeira de longas estradas',
    fr: 'Marqué par la poussière des longs chemins',
    de: 'Gezeichnet vom Staub langer Reisen',
    ru: 'Дорожная пыль и следы долгого пути',
    id: 'Berdebu akibat perjalanan panjang',
  },
  commanding: {
    en: 'Quietly commanding air that makes others pause',
    'zh-TW': '氣度沉凝威嚴，旁人說話不覺放緩半拍',
    'zh-CN': '气度沉凝威严，旁人说话不觉放缓半拍',
    ja: '周囲を自然と静まらせる落ち着いた威厳',
    ko: '주변을 저절로 숙연하게 만드는 묵직한 위엄',
    es: 'Aire imponente que inspira respeto al instante',
    'pt-BR': 'Ar imponente que inspira respeito imediato',
    fr: 'Assurance imposante qui force le respect',
    de: 'Bestimmte Ausstrahlung, die Respekt einflößt',
    ru: 'Сдержанная властность, заставляющая прислушаться',
    id: 'Pembawaan berwibawa yang membuat orang segan',
  },
  dignified: {
    en: 'Steady and composed bearing',
    'zh-TW': '神色自若、行事自有章法',
    'zh-CN': '神色自若、行事自有章法',
    ja: '揺るぎなく落ち着いた身のこなし',
    ko: '흔들림 없이 차분한 태도',
    es: 'Actitud serena y segura de sí',
    'pt-BR': 'Postura serena e firme',
    fr: 'Maintien digne et posé',
    de: 'Ruhige und würdevolle Haltung',
    ru: 'Спокойная и уверенная выправка',
    id: 'Sikap tenang dan bermartabat',
  },
  menacing: {
    en: 'Armed edge that makes strangers keep a cautious step',
    'zh-TW': '身形與隨身利器帶著鋒芒，令陌生人不自覺退半步',
    'zh-CN': '身形与随身利器带着锋芒，令陌生人不自觉退半步',
    ja: '武器と体格が放つ鋭さに周囲が思わず距離を取る気配',
    ko: '무장과 체격에서 뿜어져 나오는 날 선 긴장감',
    es: 'Presencia marcial que invita a guardar distancia',
    'pt-BR': 'Presença armada que faz desconhecidos manterem distância',
    fr: 'Port martial qui incite les inconnus à la prudence',
    de: 'Wehrhafte Ausstrahlung, die Fremde Abstand halten lässt',
    ru: 'Грозная выправка, заставляющая держаться настороже',
    id: 'Aura bersenjata yang membuat orang asing menjaga jarak',
  },
  formidable: {
    en: 'Capable build clearly accustomed to hardship',
    'zh-TW': '身姿結實俐落，一看便非尋常手無寸鐵之人',
    'zh-CN': '身姿结实利落，一看便非寻常手无寸铁之人',
    ja: '鍛えられた身のこなしで油断ならない気配',
    ko: '단련된 몸놀림에서 엿보이는 만만치 않은 기색',
    es: 'Complexión firme habituada a los peligros del camino',
    'pt-BR': 'Porte firme habituado aos perigos da estrada',
    fr: 'Carrure aguerrie aux épreuves de la route',
    de: 'Wehrhafte Statur, geübt im Umgang mit Gefahren',
    ru: 'Крепкое сложение, выдающее закалку',
    id: 'Perawakan tangguh yang terbiasa menghadapi bahaya',
  },
}

export function translateImpressionHeading(locale: SupportedLocale): string {
  return IMPRESSION_HEADINGS[locale] ?? IMPRESSION_HEADINGS.en
}

export function translateNarrativeImpressions(
  imp: { demeanor_note?: string; bearing_note?: string; martial_note?: string } | null | undefined,
  locale: SupportedLocale,
): string[] {
  if (!imp) return []
  const keys = [imp.demeanor_note, imp.bearing_note, imp.martial_note]
  const out: string[] = []
  for (const raw of keys) {
    const k = (raw || '').trim()
    if (!k) continue
    const label = NARRATIVE_IMPRESSION_LABELS[k]?.[locale]
    if (label) out.push(label)
  }
  return out
}

const STATURE_HEADINGS: Record<SupportedLocale, string> = {
  en: 'Stature & Build',
  'zh-TW': '體格與身形印象',
  'zh-CN': '体格与身形印象',
  ja: '体格と身の丈の印象',
  ko: '체격 및 신장 인상',
  es: 'Estaturay Complexión',
  'pt-BR': 'Estatura e Porte',
  fr: 'Stature et Carrure',
  de: 'Statur & Körperbau',
  ru: 'Сложение и стать',
  id: 'Perawakan & Postur',
}

const HEIGHT_IMPRESSION_LABELS: Record<string, Record<SupportedLocale, string>> = {
  infant_tiny: {
    en: 'Infant stature',
    'zh-TW': '繈褓幼齡身形',
    'zh-CN': '襁褓幼龄身形',
    ja: '乳幼児ほどの小さな体つき',
    ko: '아기 같은 작은 체구',
    es: 'Complexión infantil',
    'pt-BR': 'Estatura infantil',
    fr: 'Stature de nourrisson',
    de: 'Kleinkindstatur',
    ru: 'Младенческий рост',
    id: 'Perawakan bayi',
  },
  child_growing: {
    en: 'Child-sized growing stature',
    'zh-TW': '稚齡成長期體態',
    'zh-CN': '稚龄成长期体态',
    ja: '育ち盛りの幼い背丈',
    ko: '자라나는 어린 체구',
    es: 'Estatura infantil en crecimiento',
    'pt-BR': 'Estatura infantil em crescimento',
    fr: 'Stature enfantine en pleine croissance',
    de: 'Kindliche Wuchsstatur',
    ru: 'Подростковый невысокий рост',
    id: 'Perawakan anak yang sedang tumbuh',
  },
  adolescent_growing: {
    en: 'Adolescent growing stature',
    'zh-TW': '青澀抽條期身形',
    'zh-CN': '青涩抽条期身形',
    ja: '伸び盛りの少年少女の背丈',
    ko: '성장 중인 청소년 체격',
    es: 'Estatura adolescente en desarrollo',
    'pt-BR': 'Estatura adolescente em crescimento',
    fr: 'Stature adolescente élancée',
    de: 'Jugendliche Statur im Wachstum',
    ru: 'Юношеское сложение',
    id: 'Perawakan remaja dalam masa tumbuh',
  },
  petite_short: {
    en: 'Petite stature',
    'zh-TW': '同族中偏嬌小',
    'zh-CN': '同族中偏娇小',
    ja: '同族の中でも小柄',
    ko: '동족 중 아담한 편',
    es: 'Estatura menuda',
    'pt-BR': 'Estatura miúda',
    fr: 'Petite stature',
    de: 'Zierliche Statur',
    ru: 'Невысокий склад для своего рода',
    id: 'Bertubuh mungil',
  },
  below_average: {
    en: 'Slightly short stature',
    'zh-TW': '同族中略偏矮小',
    'zh-CN': '同族中略偏矮小',
    ja: 'やや小柄な体つき',
    ko: '다소 작은 키',
    es: 'Algo bajo de estatura',
    'pt-BR': 'Um pouco baixo',
    fr: 'Stature légèrement menue',
    de: 'Etwas unterdurchschnittliche Größe',
    ru: 'Чуть ниже среднего роста',
    id: 'Sedikit pendek',
  },
  average_height: {
    en: 'Average stature',
    'zh-TW': '同族中等身量',
    'zh-CN': '同族中等身量',
    ja: '平均的な背丈',
    ko: '평균적인 신장',
    es: 'Estatura media',
    'pt-BR': 'Estatura mediana',
    fr: 'Stature moyenne',
    de: 'Durchschnittliche Statur',
    ru: 'Средний рост',
    id: 'Postur sedang',
  },
  tall: {
    en: 'Tall stature',
    'zh-TW': '同族中稱得上高䠷',
    'zh-CN': '同族中称得上高挑',
    ja: 'すらりと背が高い',
    ko: '동족 중 큰 편',
    es: 'Estatura alta',
    'pt-BR': 'Estatura alta',
    fr: 'Grande stature',
    de: 'Hochgewachsene Statur',
    ru: 'Высокий рост',
    id: 'Postur tinggi',
  },
  towering: {
    en: 'Towering stature',
    'zh-TW': '鶴立雞群的巍峨身形',
    'zh-CN': '鹤立鸡群的巍峨身形',
    ja: '際立って長身で堂々とした体躯',
    ko: '우뚝 솟은 장신',
    es: 'Estatura imponente',
    'pt-BR': 'Estatura imponente',
    fr: 'Stature imposante',
    de: 'Hünenhafte Statur',
    ru: 'Величественный высокий рост',
    id: 'Perawakan menjulang tinggi',
  },
}

const ATTRIBUTE_HEADINGS: Record<SupportedLocale, string> = {
  en: 'Innate & Cultivated Traits',
  'zh-TW': '稟賦與資質輪廓',
  'zh-CN': '禀赋与资质轮廓',
  ja: '天賦と鍛錬の資質',
  ko: '선천적 자질과 역량',
  es: 'Dotes y Aptitudes',
  'pt-BR': 'Aptidões e Dotes',
  fr: 'Dispositions et Aptitudes',
  de: 'Veranlagung & Fähigkeiten',
  ru: 'Природные задатки',
  id: 'Bakat & Pembawaan',
}

const CORE_ATTRIBUTE_LABELS: Record<string, Record<SupportedLocale, string>> = {
  strength: {
    en: 'Strength',
    'zh-TW': '力量',
    'zh-CN': '力量',
    ja: '筋力',
    ko: '근력',
    es: 'Fuerza',
    'pt-BR': 'Força',
    fr: 'Force',
    de: 'Stärke',
    ru: 'Сила',
    id: 'Kekuatan',
  },
  constitution: {
    en: 'Constitution',
    'zh-TW': '體質',
    'zh-CN': '体质',
    ja: '頑強',
    ko: '체질',
    es: 'Constitución',
    'pt-BR': 'Constituição',
    fr: 'Constitution',
    de: 'Konstitution',
    ru: 'Выносливость',
    id: 'Ketahanan',
  },
  agility: {
    en: 'Agility',
    'zh-TW': '敏捷',
    'zh-CN': '敏捷',
    ja: '敏捷',
    ko: '민첩',
    es: 'Agilidad',
    'pt-BR': 'Agilidade',
    fr: 'Agilité',
    de: 'Gewandtheit',
    ru: 'Ловкость',
    id: 'Kelincahan',
  },
  magic: {
    en: 'Arcana',
    'zh-TW': '魔力',
    'zh-CN': '魔力',
    ja: '魔力',
    ko: '마력',
    es: 'Magia',
    'pt-BR': 'Magia',
    fr: 'Magie',
    de: 'Magie',
    ru: 'Магия',
    id: 'Sihir',
  },
}

const ATTRIBUTE_TIER_LABELS: Record<string, Record<SupportedLocale, string>> = {
  feeble: {
    en: 'Feeble',
    'zh-TW': '羸弱',
    'zh-CN': '羸弱',
    ja: 'ひ弱',
    ko: '허약함',
    es: 'Débil',
    'pt-BR': 'Frágil',
    fr: 'Chétif',
    de: 'Schwächlich',
    ru: 'Хрупкий',
    id: 'Lemah',
  },
  below_average: {
    en: 'Modest',
    'zh-TW': '略遜常人',
    'zh-CN': '略逊常人',
    ja: 'やや控えめ',
    ko: '다소 부족함',
    es: 'Modesto',
    'pt-BR': 'Modesto',
    fr: 'Modeste',
    de: 'Unterdurchschnittlich',
    ru: 'Скромный',
    id: 'Cukup lemah',
  },
  ordinary: {
    en: 'Ordinary',
    'zh-TW': '平實尋常',
    'zh-CN': '平实寻常',
    ja: '並程度',
    ko: '평범함',
    es: 'Común',
    'pt-BR': 'Comum',
    fr: 'Ordinaire',
    de: 'Gewöhnlich',
    ru: 'Обычный',
    id: 'Biasa',
  },
  capable: {
    en: 'Capable',
    'zh-TW': '頗具火候',
    'zh-CN': '颇具火候',
    ja: '相応の実力',
    ko: '능숙함',
    es: 'Capaz',
    'pt-BR': 'Capaz',
    fr: 'Capable',
    de: 'Tüchtig',
    ru: 'Способный',
    id: 'Cakap',
  },
  exceptional: {
    en: 'Exceptional',
    'zh-TW': '出類拔萃',
    'zh-CN': '出类拔萃',
    ja: '傑出している',
    ko: '뛰어남',
    es: 'Excepcional',
    'pt-BR': 'Excepcional',
    fr: 'Exceptionnel',
    de: 'Herausragend',
    ru: 'Исключительный',
    id: 'Luar biasa',
  },
  masterful: {
    en: 'Masterful',
    'zh-TW': '登峰造極之姿',
    'zh-CN': '登峰造极之姿',
    ja: '達人の域',
    ko: '거장의 경지',
    es: 'Magistral',
    'pt-BR': 'Magistral',
    fr: 'Magistral',
    de: 'Meisterhaft',
    ru: 'Мастерский',
    id: 'Ahli',
  },
  pinnacle: {
    en: 'Mortal Pinnacle',
    'zh-TW': '凡俗頂尖',
    'zh-CN': '凡俗顶尖',
    ja: '人域の極み',
    ko: '필멸자의 정점',
    es: 'Cúspide mortal',
    'pt-BR': 'Ápice mortal',
    fr: 'Sommet mortel',
    de: 'Gipfel der Sterblichen',
    ru: 'Предел смертных',
    id: 'Puncak fana',
  },
  transcendent: {
    en: 'Transcendent',
    'zh-TW': '超越凡俗界限',
    'zh-CN': '超越凡俗界限',
    ja: '常理を超越',
    ko: '초월적',
    es: 'Trascendente',
    'pt-BR': 'Transcendente',
    fr: 'Transcendant',
    de: 'Transzendent',
    ru: 'Запредельный',
    id: 'Melampaui batas',
  },
}

const HAIR_COLOR_LABELS: Record<string, Record<SupportedLocale, string>> = {
  jet_black: {
    en: 'Jet-black',
    'zh-TW': '烏黑',
    'zh-CN': '乌黑',
    ja: '漆黒',
    ko: '칠흑색',
    es: 'Negro azabache',
    'pt-BR': 'Preto azeviche',
    fr: 'Noir corbeau',
    de: 'Tiefschwarz',
    ru: 'Иссиня-чёрный',
    id: 'Hitam legam',
  },
  dark_brown: {
    en: 'Dark brown',
    'zh-TW': '深棕',
    'zh-CN': '深棕',
    ja: '濃い茶色',
    ko: '짙은 갈색',
    es: 'Castaño oscuro',
    'pt-BR': 'Castanho-escuro',
    fr: 'Brun foncé',
    de: 'Dunkelbraun',
    ru: 'Тёмно-русый',
    id: 'Cokelat tua',
  },
  chestnut: {
    en: 'Chestnut',
    'zh-TW': '栗棕',
    'zh-CN': '栗棕',
    ja: '栗色',
    ko: '밤색',
    es: 'Castaño',
    'pt-BR': 'Castanho',
    fr: 'Châtain',
    de: 'Kastanienbraun',
    ru: 'Каштановый',
    id: 'Cokelat berangan',
  },
  auburn: {
    en: 'Auburn',
    'zh-TW': '赤褐',
    'zh-CN': '赤褐',
    ja: '赤褐色',
    ko: '적갈색',
    es: 'Cobrizo',
    'pt-BR': 'Ruivo-acastanhado',
    fr: 'Auburn',
    de: 'Rotbraun',
    ru: 'Рыже-каштановый',
    id: 'Cokelat kemerahan',
  },
  golden_blonde: {
    en: 'Golden blonde',
    'zh-TW': '金黃',
    'zh-CN': '金黄',
    ja: '黄金色',
    ko: '금발',
    es: 'Rubio dorado',
    'pt-BR': 'Loiro dourado',
    fr: 'Blond doré',
    de: 'Goldblond',
    ru: 'Золотистый блонд',
    id: 'Pirang keemasan',
  },
  ash_blonde: {
    en: 'Ash blonde',
    'zh-TW': '灰金',
    'zh-CN': '灰金',
    ja: 'アッシュブロンド',
    ko: '애쉬 블론드',
    es: 'Rubio ceniza',
    'pt-BR': 'Loiro acinzentado',
    fr: 'Blond cendré',
    de: 'Aschblond',
    ru: 'Пепельный блонд',
    id: 'Pirang abu',
  },
  silver_white: {
    en: 'Silver-white',
    'zh-TW': '銀白',
    'zh-CN': '银白',
    ja: '銀白',
    ko: '은백색',
    es: 'Blanco plateado',
    'pt-BR': 'Branco-prateado',
    fr: 'Blanc argenté',
    de: 'Silberweiß',
    ru: 'Серебристо-белый',
    id: 'Putih keperakan',
  },
  crimson: {
    en: 'Crimson',
    'zh-TW': '緋紅',
    'zh-CN': '绯红',
    ja: '真紅',
    ko: '진홍빛',
    es: 'Carmesí',
    'pt-BR': 'Carmesim',
    fr: 'Cramoisi',
    de: 'Karmesinrot',
    ru: 'Багровый',
    id: 'Merah tua',
  },
  emerald: {
    en: 'Emerald',
    'zh-TW': '蒼翠',
    'zh-CN': '苍翠',
    ja: '翠緑',
    ko: '비취색',
    es: 'Esmeralda',
    'pt-BR': 'Esmeralda',
    fr: 'Émeraude',
    de: 'Smaragdgrün',
    ru: 'Изумрудный',
    id: 'Zamrud',
  },
}

const HAIR_LENGTH_LABELS: Record<string, Record<SupportedLocale, string>> = {
  bald: {
    en: 'shaved head',
    'zh-TW': '剃光短髮',
    'zh-CN': '剃光短发',
    ja: '剃り上げた頭',
    ko: '민머리',
    es: 'cabeza rapada',
    'pt-BR': 'cabeça raspada',
    fr: 'crâne rasé',
    de: 'kahlrasiert',
    ru: 'бритая голова',
    id: 'kepala plontos',
  },
  buzz_short: {
    en: 'close-cropped hair',
    'zh-TW': '俐落寸髮',
    'zh-CN': '利落寸发',
    ja: '刈り込んだ短髪',
    ko: '짧게 깎은 머리',
    es: 'pelo muy corto',
    'pt-BR': 'cabelo bem curto',
    fr: 'cheveux très courts',
    de: 'sehr kurzes Haar',
    ru: 'очень короткие волосы',
    id: 'rambut cepak',
  },
  short: {
    en: 'short hair',
    'zh-TW': '短髮',
    'zh-CN': '短发',
    ja: '短髪',
    ko: '단발',
    es: 'pelo corto',
    'pt-BR': 'cabelo curto',
    fr: 'cheveux courts',
    de: 'kurzes Haar',
    ru: 'короткие волосы',
    id: 'rambut pendek',
  },
  shoulder: {
    en: 'shoulder-length hair',
    'zh-TW': '及肩髮',
    'zh-CN': '及肩发',
    ja: '肩までの髪',
    ko: '어깨 길이 머리',
    es: 'melena hasta los hombros',
    'pt-BR': 'cabelo nos ombros',
    fr: 'cheveux aux épaules',
    de: 'schulterlanges Haar',
    ru: 'волосы до плеч',
    id: 'rambut sebahu',
  },
  long_waist: {
    en: 'long flowing hair',
    'zh-TW': '及腰長髮',
    'zh-CN': '及腰长发',
    ja: '腰まで届く長髪',
    ko: '허리까지 내려오는 긴 머리',
    es: 'cabello largo hasta la cintura',
    'pt-BR': 'cabelo longo na cintura',
    fr: 'longue chevelure jusqu’à la taille',
    de: 'langes, hüftlanges Haar',
    ru: 'длинные волосы до пояса',
    id: 'rambut panjang sepinggang',
  },
}

const MUTABLE_APPEARANCE_HEADINGS: Record<SupportedLocale, string> = {
  en: 'Current Grooming & Marks',
  'zh-TW': '當前髮式與歲月印記',
  'zh-CN': '当前发式与岁月印记',
  ja: '現在の髪と刻まれた印',
  ko: '현재 머리 스타일과 흔적',
  es: 'Cabello y Marcas Actuales',
  'pt-BR': 'Aparência Mutável e Marcas',
  fr: 'Coiffure et Marques Actuelles',
  de: 'Aktuelle Frisur & Merkmale',
  ru: 'Текущая причёска и приметы',
  id: 'Gaya Rambut & Tanda Saat Ini',
}

export function translateStatureHeading(locale: SupportedLocale): string {
  return STATURE_HEADINGS[locale] ?? STATURE_HEADINGS.en
}

export function translateStatureImpression(
  attrs: { height_impression?: string; build_impression?: string } | null | undefined,
  locale: SupportedLocale,
): string {
  if (!attrs) return ''
  const hKey = (attrs.height_impression || '').trim()
  const hLabel = HEIGHT_IMPRESSION_LABELS[hKey]?.[locale] ?? HEIGHT_IMPRESSION_LABELS[hKey]?.en ?? ''
  const rawBuild = (attrs.build_impression || '').trim()
  const bLabel = rawBuild ? translateBodyType(rawBuild, locale) : ''
  return [hLabel, bLabel].filter(Boolean).join(' · ')
}

export function translateAttributeHeading(locale: SupportedLocale): string {
  return ATTRIBUTE_HEADINGS[locale] ?? ATTRIBUTE_HEADINGS.en
}

export function translateAttributeTiers(
  attrs: { attribute_tiers?: Record<string, string | undefined> } | null | undefined,
  locale: SupportedLocale,
): Array<{ key: string; label: string; tierLabel: string; tierKey: string }> {
  if (!attrs?.attribute_tiers) return []
  const order = ['strength', 'constitution', 'agility', 'magic']
  const out: Array<{ key: string; label: string; tierLabel: string; tierKey: string }> = []
  for (const key of order) {
    const tierKey = (attrs.attribute_tiers[key] || '').trim()
    if (!tierKey) continue
    const label = CORE_ATTRIBUTE_LABELS[key]?.[locale] ?? CORE_ATTRIBUTE_LABELS[key]?.en ?? key
    const tierLabel = ATTRIBUTE_TIER_LABELS[tierKey]?.[locale] ?? ATTRIBUTE_TIER_LABELS[tierKey]?.en ?? tierKey
    out.push({ key, label, tierLabel, tierKey })
  }
  return out
}

export function translateMutableAppearanceHeading(locale: SupportedLocale): string {
  return MUTABLE_APPEARANCE_HEADINGS[locale] ?? MUTABLE_APPEARANCE_HEADINGS.en
}

export function translateMutableAppearanceSummary(
  mut:
    | {
        hair_color?: string
        hair_length?: string
        hair_texture?: string
        facial_hair?: string
        scars?: string[]
        tattoos?: string[]
      }
    | null
    | undefined,
  locale: SupportedLocale,
): string[] {
  if (!mut) return []
  const out: string[] = []
  const color = (mut.hair_color || '').trim()
  const len = (mut.hair_length || '').trim()
  const colorText = color ? HAIR_COLOR_LABELS[color]?.[locale] ?? HAIR_COLOR_LABELS[color]?.en ?? color : ''
  const lenText = len ? HAIR_LENGTH_LABELS[len]?.[locale] ?? HAIR_LENGTH_LABELS[len]?.en ?? len : ''
  if (len === 'bald' && lenText) {
    out.push(lenText)
  } else if (colorText || lenText) {
    const sep = locale.startsWith('zh') || locale === 'ja' ? '' : ' '
    out.push([colorText, lenText].filter(Boolean).join(sep))
  }
  for (const s of mut.scars ?? []) {
    if (s && s.trim()) out.push(s.trim())
  }
  for (const t of mut.tattoos ?? []) {
    if (t && t.trim()) out.push(t.trim())
  }
  return out
}

