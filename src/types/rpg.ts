export interface VisibilityProfile {
  race: string
  body_type: string
  appearance_notes: string
  visible_equipment: string[]
}

export interface IdentityCard {
  origins: string[]
  titles: string[]
  skills: string[]
  passives: string[]
  items: string[]
  backstory: string
}

export interface PlayerCharacter {
  id: string
  user_sub: string
  name: string
  is_active: boolean
  visibility_profile: VisibilityProfile
  identity_card: IdentityCard
  created_at?: string | null
  updated_at?: string | null
}

export type KnowledgeFactCategory = 'identity' | 'skill' | 'passive' | 'equipment' | 'story'
export type KnowledgeSourceType = 'self_disclosed' | 'heard_from_player' | 'heard_from_npc' | 'observed'

export interface NpcCharacterKnowledge {
  id: string
  npc_id: string
  target_character_id: string
  fact_category: KnowledgeFactCategory
  fact_content: string
  source_type: KnowledgeSourceType
  source_actor_id?: string | null
  source_actor_name: string
  room_id?: string | null
  learned_at: string
}

export interface AdventurerUser {
  sub: string
  name: string
  email: string
  picture: string
  idToken: string
}

export interface SceneSnapshot {
  location: string
  weather: string
  time_of_day: string
  atmosphere: string
}

export interface LLMProviderHealth {
  name: string
  model: string
  healthy: boolean
  cooldown_remaining_sec?: number
}

export interface LLMStatusSnapshot {
  active_provider: string
  active_model: string
  fallback_active: boolean
  chain: LLMProviderHealth[]
}

export type SenderType = 'user' | 'npc' | 'narrator'

export interface ChatMessageItem {
  id: string
  room_id: string
  sender_type: SenderType
  sender_id: string
  sender_name: string
  content: string
  scene_snapshot?: SceneSnapshot | null
  created_at: string
  streaming?: boolean
  llm_provider?: string
  llm_model?: string
  llm_fallback?: boolean
}

export interface NpcProfile {
  id: string
  name: string
  race: string
  rpgClass: string
  avatar: string
  badgeColor: string
  bio: string
}

export interface WSEventPayload {
  type: string
  room_id?: string
  message_id?: string
  sender_type?: SenderType
  sender_id?: string
  sender_name?: string
  character_id?: string
  visibility_profile?: VisibilityProfile
  content?: string
  chunk?: string
  scene?: SceneSnapshot
  llm?: LLMStatusSnapshot
  llm_provider?: string
  llm_model?: string
  llm_fallback?: boolean
  created_at?: string
  error?: string
}

export interface IdentityTemplate {
  id: string
  label: string
  subtitle: string
  visibility_profile: VisibilityProfile
  identity_card: IdentityCard
}

export const RACE_SUGGESTIONS: string[] = ['人類', '精靈', '半精靈', '矮人', '獸人', '龍裔', '星詠混血']

export const BODY_TYPE_SUGGESTIONS: string[] = ['纖細', '勻稱', '高大結實', '嬌小靈巧', '壯碩', '修長']

export const TAG_INSPIRATIONS: Record<
  'visible_equipment' | 'origins' | 'titles' | 'skills' | 'passives' | 'items',
  string[]
> = {
  visible_equipment: ['略微生鏽的鐵錘', '刻有聖徽的舊斗篷', '微光符文短劍', '舊草藥皮囊', '防風銅提燈'],
  origins: ['旅人', '流亡鐵匠', '聖殿見習生', '草藥學徒', '商船水手', '退隱守夜人'],
  titles: ['港邊的新客', '持光鍛造師', '無名行者', '星錨酒館常客'],
  skills: ['聖光治癒', '單手劍術', '武器鍛造', '火球術', '草藥調劑', '暗巷偵查', '風語術'],
  passives: ['雙手佈滿鍛造繭', '對魔力波動敏感', '酒量極差', '畏寒', '淺眠警覺', '極度路癡'],
  items: ['一封未拆封的推薦信', '備用火石', '泛黃的航海圖', '家族銅戒', '裝滿乾草藥的小瓶'],
}

export const IDENTITY_TEMPLATES: IdentityTemplate[] = [
  {
    id: 'minimal-traveler',
    label: '極簡旅人',
    subtitle: '幾乎空白的起點，讓後續聊天與故事自然長出一切',
    visibility_profile: {
      race: '人類',
      body_type: '勻稱',
      appearance_notes: '風塵僕僕的旅裝，神色平靜',
      visible_equipment: [],
    },
    identity_card: {
      origins: ['旅人'],
      titles: [],
      skills: [],
      passives: [],
      items: [],
      backstory: '',
    },
  },
  {
    id: 'holy-blacksmith',
    label: '會打鐵的聖光劍士',
    subtitle: '同時精通聖光、打鐵與單手劍的混搭冒險者',
    visibility_profile: {
      race: '人類',
      body_type: '高大結實',
      appearance_notes: '圍著沾有煤灰的皮革圍裙，披著邊緣磨損的舊斗篷',
      visible_equipment: ['略微生鏽的鐵錘', '刻有聖徽的長劍'],
    },
    identity_card: {
      origins: ['流亡鐵匠', '聖殿見習生'],
      titles: ['持光鍛造師'],
      skills: ['聖光治癒', '武器鍛造', '單手劍術'],
      passives: ['雙手佈滿鍛造繭', '酒量極差'],
      items: ['一封未拆封的推薦信', '磨刀石'],
      backstory: '在邊境鐵匠鋪長大，修補舊聖徽時意外點亮了微弱的聖光。',
    },
  },
  {
    id: 'herbal-wanderer',
    label: '不懂火球的草藥流浪法師',
    subtitle: '偏愛草藥與微風法術、卻對攻擊魔法毫無天賦的學者',
    visibility_profile: {
      race: '精靈',
      body_type: '修長',
      appearance_notes: '衣袖沾著淡淡草藥香，指尖微涼',
      visible_equipment: ['舊草藥皮囊', '白蠟木短杖'],
    },
    identity_card: {
      origins: ['草藥學徒', '流浪學者'],
      titles: ['林間採藥人'],
      skills: ['草藥調劑', '風語術', '微光照明'],
      passives: ['對魔力波動敏感', '畏寒', '不會火系魔法'],
      items: ['手繪藥草圖鑑', '乾燥薄荷葉'],
      backstory: '離開學院後靠著調配安神藥湯在各港鎮間旅行。',
    },
  },
  {
    id: 'harbor-watchman',
    label: '退隱的港邊守夜人',
    subtitle: '熟知暗巷傳聞與商船暗號的謹慎老兵',
    visibility_profile: {
      race: '矮人',
      body_type: '壯碩',
      appearance_notes: '左眉有一道舊疤，總是挑選靠牆能看清門口的位置',
      visible_equipment: ['防風銅提燈', '短柄戰斧'],
    },
    identity_card: {
      origins: ['退隱守夜人'],
      titles: ['港邊的老熟面孔'],
      skills: ['暗巷偵查', '重盾格擋', '辨識船旗'],
      passives: ['淺眠警覺', '認得每艘商船的旗幟'],
      items: ['舊銅哨', '港口值夜日誌'],
      backstory: '卸下公會巡夜職務後，依舊習慣在起風的黃昏留意陌生旅人。',
    },
  },
]

export const KNOWLEDGE_CATEGORY_LABELS: Record<KnowledgeFactCategory, string> = {
  identity: '身分／稱號',
  skill: '武技／魔法',
  passive: '被動特質',
  equipment: '物品／裝備',
  story: '背景故事',
}

export const KNOWLEDGE_SOURCE_LABELS: Record<KnowledgeSourceType, string> = {
  self_disclosed: '本人親口告知',
  heard_from_player: '玩家轉述',
  heard_from_npc: 'NPC 轉述',
  observed: '現場目擊',
}

export const TAVERN_NPCS: NpcProfile[] = [
  {
    id: 'npc-innkeeper',
    name: '老闆娘・艾琳',
    race: '人類',
    rpgClass: '酒館掌櫃',
    avatar: '/assets/npc-innkeeper.jpg',
    badgeColor: '#e09145',
    bio: '港邊酒館的靈魂人物，熟知商船航線與各地冒險者傳聞，總會在起風時遞上一碗熱湯。',
  },
  {
    id: 'npc-knight',
    name: '流浪劍士・雷恩',
    race: '半精靈',
    rpgClass: '符文劍士',
    avatar: '/assets/npc-knight.jpg',
    badgeColor: '#4cc9f0',
    bio: '佩帶微光符文長劍的沉默劍客，對魔力波動與天氣異象有著近乎本能的警覺。',
  },
]
