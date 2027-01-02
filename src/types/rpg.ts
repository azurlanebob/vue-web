export interface StarTime {
  year: number
  month: number
  day: number
  hour: number
  minute: number
}

export type CreationTimePeriod = 'morning' | 'noon' | 'afternoon' | 'evening'

export interface CreationTimePeriodOption {
  key: CreationTimePeriod
  label: '早上' | '中午' | '下午' | '晚上'
  hour: number
  minute: number
}

export interface CalendarConfig {
  id: string
  name: string
  era_label: string
  year_offset: number
  is_canonical: boolean
}

export interface RegionConfig {
  id: string
  name: string
  default_calendar_id: string
  climate_profile?: Record<string, unknown>
}

export type CardEntryStatus = 'confirmed' | 'suspected' | 'historical'

export interface CardEntry {
  value: string
  status: CardEntryStatus
  recorded_at?: string | null
  recorded_star_time?: StarTime | null
  note?: string | null
}

export interface VisibilityProfile {
  race: string
  gender?: string
  body_type: string
  appearance_template?: string
  appearance_notes: string
  appearance_notes_en?: string
  appearance_translations?: Record<string, string>
  visible_equipment: CardEntry[]
}

export interface WorldRaceConfig {
  key: string
  label: string
  playable?: boolean
  entity_kind?: string
  size_tier?: string
  natural_lifespan_years?: number
  adult_age?: number
  base_allure?: number
  base_presence?: number
  base_threat?: number
  translations?: Record<string, string>
  public_description?: string
}

export interface NarrativeImpressions {
  demeanor_note?: string
  bearing_note?: string
  martial_note?: string
}

export interface MutableAppearanceView {
  hair_color?: string
  hair_length?: string
  hair_texture?: string
  facial_hair?: string
  scars?: string[]
  tattoos?: string[]
}

export interface NarrativeAttributes {
  growth_stage?: 'infant' | 'child' | 'adolescent' | 'adult' | string
  height_impression?: string
  build_impression?: string
  attribute_tiers?: {
    strength?: string
    constitution?: string
    agility?: string
    magic?: string
    [key: string]: string | undefined
  }
  has_external_bonuses?: boolean
  external_bonus_labels?: string[]
  mutable_appearance?: MutableAppearanceView
}

export interface WorldPublicConfig {
  id: string
  name: string
  display_name: string
  races: WorldRaceConfig[]
  starting_character_policy?: Record<string, unknown>
}

export interface AdvancedCreationPreviewItem {
  name: string
  category?: string
  is_heirloom?: boolean
  base_value_copper?: number
  was_downgraded: boolean
}

export interface AdvancedCreationPreviewTrait {
  type: 'skill' | 'passive'
  value: string
  note?: string
}

export interface AdvancedCreationPreview {
  preview_token: string
  expires_in_sec: number
  world_id: string
  character_name: string | null
  display_traveler_name: string
  race: string
  is_new_world_race: boolean
  custom_race?: WorldRaceConfig | null
  gender: string
  body_type: string
  appearance_notes: string
  appearance_notes_en: string
  origin_label: string
  equipped_items: AdvancedCreationPreviewItem[]
  carried_items: AdvancedCreationPreviewItem[]
  wallet_copper: number
  gold_bars: number
  wealth_notes: string[]
  traits: AdvancedCreationPreviewTrait[]
  downgraded_notices: string[]
  narrative_attributes?: NarrativeAttributes | null
}

export interface IdentityCard {
  names: CardEntry[]
  origins: CardEntry[]
  titles: CardEntry[]
  skills: CardEntry[]
  passives: CardEntry[]
  items: CardEntry[]
  backstory: string
}

export interface CardHistoryEntry {
  id: string
  field: string
  value: string
  star_time: StarTime
  star_timestamp: number
  suspected: boolean
  source: string
}

export interface CurrencyDenomination {
  key: string
  label: string
  multiplier: number
  translations?: Record<string, string>
}

export interface DenominationAmount {
  key: string
  label: string
  multiplier: number
  amount: number
  translations?: Record<string, string>
}

export interface CurrencyConfig {
  id: string
  world_id: string
  code: string
  name: string
  base_unit_name: string
  denominations: CurrencyDenomination[]
  exchange_rate_to_base: number
  is_default: boolean
  is_active: boolean
  translations?: Record<string, string>
}

export interface WalletBalance {
  id: string
  world_id: string
  currency_id: string
  currency_code: string
  currency_name: string
  currency_translations?: Record<string, string>
  denominations?: CurrencyDenomination[]
  balance: number
  breakdown?: DenominationAmount[]
  updated_star_timestamp: number
}

export interface InventoryItem {
  id: string
  world_id: string
  template_id?: string | null
  template_code?: string | null
  canonical_name: string
  original_name?: string | null
  source_locale?: string
  translations?: Record<string, string>
  category: string
  rarity_tier?: number
  is_stackable?: boolean
  quantity: number
  item_status: string
  instance_stats?: Record<string, unknown>
  base_stats?: Record<string, unknown>
  base_value?: number
  is_trackable?: boolean
  condition_score?: number
  acquired_star_timestamp: number
  acquired_star_time?: StarTime | null
  updated_star_timestamp?: number
}

export interface CharacterAssetsPayload {
  character_id: string
  world_id: string
  currencies?: CurrencyConfig[]
  wallets: WalletBalance[]
  inventories: InventoryItem[]
}

export interface WorldLocationOption {
  id: string
  world_id?: string
  name: string
  canonical_name?: string
  subtitle?: string | null
  subtitle_translations?: Record<string, string>
  translations?: Record<string, string>
  location_kind?: string
  building_size?: string | null
  map_icon?: string | null
  center_x?: number
  center_y?: number
  center_z?: number
  min_x?: number
  max_x?: number
  min_y?: number
  max_y?: number
  min_z?: number
  max_z?: number
  chunk_x?: number
  chunk_y?: number
  construction_start_star_timestamp?: number
  built_at_star_timestamp?: number
  is_dynamic?: boolean
  can_edit?: boolean
}

export interface MacroRegionFootprint {
  id: string
  world_id?: string
  name: string
  translations?: Record<string, string>
  macro_terrain: 'forest' | 'mountain' | 'sea' | 'swamp' | 'wasteland' | string
  min_x: number
  max_x: number
  min_y: number
  max_y: number
  created_star_timestamp?: number
}

export interface ExistingNPCOption {
  id: string
  name: string
  display_name?: string
  race?: string
  appearance_summary?: string
  location?: string
  scene_tier?: string
}

export interface ExistingLocationOption {
  id: string
  name: string
  display_name?: string
  subtitle?: string
  map_icon?: string
  environment_type?: string
  location_kind?: string
}

export interface PendingNPCCreationDraft {
  draft_id: string
  name?: string
  appearance_callout?: string
  canonical_name?: string
  entity_kind: 'sentient' | 'creature' | string
  race: string
  gender?: string
  body_type?: string
  size_tier?: string
  mobility?: string
  initial_acquaintance_status?: string
  known_by_player: boolean
  description?: string
  source_quote?: string
  coop_segment_speaker?: string
  join_focus: boolean
  existing_npcs?: ExistingNPCOption[]
}

export interface PendingSceneCreationDraft {
  draft_id: string
  location_name: string
  subtitle?: string
  environment_type?: string
  scale_tier?: 'small_indoor' | 'outpost_park' | 'large_landmark' | 'macro_domain' | string
  macro_terrain?: string
  security_level?: string
  traffic_level?: string
  description?: string
  source_quote?: string
  move_immediately: boolean
  from_explicit_move: boolean
  parent_macro_region?: MacroRegionFootprint | null
  existing_locations?: ExistingLocationOption[]
}

export interface CreationPromptConfirmation {
  pending_id: string
  character_id?: string
  steps: ('npc' | 'scene' | string)[]
  npc_drafts?: PendingNPCCreationDraft[]
  scene_draft?: PendingSceneCreationDraft | null
  reason?: string
}

export interface NPCCreationAction {
  draft_id?: string
  action: 'create' | 'bind_existing' | 'cancel' | string
  existing_npc_id?: string
  alias_to_add?: string
  entity_kind?: string
  race?: string
  gender?: string
  body_type?: string
  size_tier?: string
  name?: string
  known_by_player?: boolean
  mobility?: string
  initial_acquaintance_status?: string
  description?: string
  join_focus?: boolean
}

export interface SceneCreationAction {
  draft_id?: string
  action: 'create' | 'create_default' | 'bind_existing' | 'stay' | string
  existing_loc_id?: string
  alias_to_add?: string
  location_name?: string
  subtitle?: string
  environment_type?: string
  scale_tier?: string
  macro_terrain?: string
  security_level?: string
  traffic_level?: string
  description?: string
  move_immediately?: boolean
  independent_coords?: boolean
}

export interface CreationPromptResolution {
  pending_id: string
  character_id?: string
  npc_actions?: NPCCreationAction[]
  scene_action?: SceneCreationAction | null
}

export interface NpcDetailView {
  id: string
  display_name: string
  known_by_viewer: boolean
  entity_kind: 'sentient' | 'creature' | string
  can_speak: boolean
  race: string
  gender?: string
  body_type?: string
  size_tier?: string
  mobility: string
  home_location?: string
  appearance_summary: string
  outward_demeanor?: string
  speaking_style?: string
  story_background?: string
  avatar_url?: string
  relationship_label: string
  known_facts: Array<{
    id?: string
    category?: string
    fact_summary: string
    is_suspected?: boolean
    star_timestamp?: number
  }>
  can_edit: boolean
  race_locked: boolean
  gender_locked: boolean
}

export interface LocationDetailView {
  location: WorldMapLocation & {
    description?: string
    environment_type?: string
    security_level?: string
    traffic_level?: string
  }
  display_name: string
  display_subtitle?: string
  status: string
  summary?: string
  visual_url?: string
  visible_objects: Array<{
    id: string
    name: string
    display_name?: string
    status?: string
    quantity?: number
  }>
  parent_macro_region?: MacroRegionFootprint | null
  can_edit: boolean
}

export interface NPCCreationPreviewResult {
  valid: boolean
  reason_code?: string
  message?: string
  entity_kind: string
  race: string
  gender: string
  body_type: string
  size_tier: string
  appearance_summary: string
  appearance_callout: string
  rpg_class?: string
  outward_demeanor?: string
}

export interface SceneCreationPreviewResult {
  valid: boolean
  reason_code?: string
  message?: string
  location_name: string
  subtitle?: string
  environment_type: string
  scale_tier: string
  macro_terrain?: string
  map_icon: string
  fused_landmark_name?: string
  parent_macro_region?: MacroRegionFootprint | null
}

export interface WorldMapTenancy {
  business_type?: string | null
  name?: string | null
  map_icon?: string | null
}

export interface WorldMapLocation {
  id: string
  world_id?: string
  region_id?: string | null
  name: string
  display_name?: string
  canonical_name?: string
  subtitle?: string | null
  display_subtitle?: string | null
  subtitle_translations?: Record<string, string>
  translations?: Record<string, string>
  location_kind?: string
  building_size?: string | null
  building_state?: 'absent' | 'under_construction' | 'intact' | string
  lifecycle_status?: 'natural' | 'under_construction' | 'built' | 'not_built' | string
  status?: string
  business_type?: string | null
  map_icon?: string | null
  tenancy?: WorldMapTenancy | null
  center_x: number
  center_y: number
  center_z: number
  min_x: number
  max_x: number
  min_y: number
  max_y: number
  min_z: number
  max_z: number
  chunk_x?: number
  chunk_y?: number
  construction_start_star_timestamp?: number
  built_at_star_timestamp?: number
  is_dynamic?: boolean
  can_edit?: boolean
}

export interface MacroRegionFootprint {
  id: string
  world_id?: string
  name: string
  translations?: Record<string, string>
  macro_terrain: 'forest' | 'mountain' | 'sea' | 'swamp' | 'wasteland' | string
  min_x: number
  max_x: number
  min_y: number
  max_y: number
  created_star_timestamp?: number
}

export interface ExistingNPCOption {
  id: string
  name: string
  display_name?: string
  race?: string
  appearance_summary?: string
  location?: string
  scene_tier?: string
}

export interface ExistingLocationOption {
  id: string
  name: string
  display_name?: string
  subtitle?: string
  map_icon?: string
  environment_type?: string
  location_kind?: string
}

export interface PendingNPCCreationDraft {
  draft_id: string
  name?: string
  appearance_callout?: string
  canonical_name?: string
  entity_kind: 'sentient' | 'creature' | string
  race: string
  gender?: string
  body_type?: string
  size_tier?: string
  mobility?: string
  initial_acquaintance_status?: string
  known_by_player: boolean
  description?: string
  source_quote?: string
  coop_segment_speaker?: string
  join_focus: boolean
  existing_npcs?: ExistingNPCOption[]
}

export interface PendingSceneCreationDraft {
  draft_id: string
  location_name: string
  subtitle?: string
  environment_type?: string
  scale_tier?: 'small_indoor' | 'outpost_park' | 'large_landmark' | 'macro_domain' | string
  macro_terrain?: string
  security_level?: string
  traffic_level?: string
  description?: string
  source_quote?: string
  move_immediately: boolean
  from_explicit_move: boolean
  parent_macro_region?: MacroRegionFootprint | null
  existing_locations?: ExistingLocationOption[]
}

export interface CreationPromptConfirmation {
  pending_id: string
  character_id?: string
  steps: ('npc' | 'scene' | string)[]
  npc_drafts?: PendingNPCCreationDraft[]
  scene_draft?: PendingSceneCreationDraft | null
  reason?: string
}

export interface NPCCreationAction {
  draft_id?: string
  action: 'create' | 'bind_existing' | 'cancel' | string
  existing_npc_id?: string
  alias_to_add?: string
  entity_kind?: string
  race?: string
  gender?: string
  body_type?: string
  size_tier?: string
  name?: string
  known_by_player?: boolean
  mobility?: string
  initial_acquaintance_status?: string
  description?: string
  join_focus?: boolean
}

export interface SceneCreationAction {
  draft_id?: string
  action: 'create' | 'create_default' | 'bind_existing' | 'stay' | string
  existing_loc_id?: string
  alias_to_add?: string
  location_name?: string
  subtitle?: string
  environment_type?: string
  scale_tier?: string
  macro_terrain?: string
  security_level?: string
  traffic_level?: string
  description?: string
  move_immediately?: boolean
  independent_coords?: boolean
}

export interface CreationPromptResolution {
  pending_id: string
  character_id?: string
  npc_actions?: NPCCreationAction[]
  scene_action?: SceneCreationAction | null
}

export interface NpcDetailView {
  id: string
  display_name: string
  known_by_viewer: boolean
  entity_kind: 'sentient' | 'creature' | string
  can_speak: boolean
  race: string
  gender?: string
  body_type?: string
  size_tier?: string
  mobility: string
  home_location?: string
  appearance_summary: string
  outward_demeanor?: string
  speaking_style?: string
  story_background?: string
  avatar_url?: string
  relationship_label: string
  known_facts: Array<{
    id?: string
    category?: string
    fact_summary: string
    is_suspected?: boolean
    star_timestamp?: number
  }>
  can_edit: boolean
  race_locked: boolean
  gender_locked: boolean
}

export interface LocationDetailView {
  location: WorldMapLocation & {
    description?: string
    environment_type?: string
    security_level?: string
    traffic_level?: string
  }
  display_name: string
  display_subtitle?: string
  status: string
  summary?: string
  visual_url?: string
  visible_objects: Array<{
    id: string
    name: string
    display_name?: string
    status?: string
    quantity?: number
  }>
  parent_macro_region?: MacroRegionFootprint | null
  can_edit: boolean
}

export interface NPCCreationPreviewResult {
  valid: boolean
  reason_code?: string
  message?: string
  entity_kind: string
  race: string
  gender: string
  body_type: string
  size_tier: string
  appearance_summary: string
  appearance_callout: string
  rpg_class?: string
  outward_demeanor?: string
}

export interface SceneCreationPreviewResult {
  valid: boolean
  reason_code?: string
  message?: string
  location_name: string
  subtitle?: string
  environment_type: string
  scale_tier: string
  macro_terrain?: string
  map_icon: string
  fused_landmark_name?: string
  parent_macro_region?: MacroRegionFootprint | null
}

export interface TravelEstimateResponse {
  distance_meters: number
  travel_minutes: number
  rest_minutes?: number
  overnight_minutes?: number
  effective_mode: string
  mode_label?: string
  duration_label?: string
  will_exhaust_sprint?: boolean
  needs_overnight_camp?: boolean
}

export interface PlayerCharacter {
  id: string
  user_sub: string
  world_id?: string
  starting_location?: string | null
  pos_x?: number
  pos_y?: number
  pos_z?: number
  last_heading?: string | null
  travel_mode?: string | null
  name: string
  is_active: boolean
  appearance_template?: string
  age?: number
  birth_star_year?: number
  birth_star_timestamp?: number
  starting_star_time?: StarTime
  current_star_time?: StarTime
  current_star_timestamp?: number
  avatar_url?: string | null
  avatars?: ActorAvatar[]
  visual_seed?: number
  appearance_seed_prompt?: string | null
  visibility_profile: VisibilityProfile
  narrative_impressions?: NarrativeImpressions | null
  narrative_attributes?: NarrativeAttributes | null
  identity_card: IdentityCard
  wallets?: WalletBalance[]
  inventories?: InventoryItem[]
  suspected_fields?: Record<string, string[]>
  card_history?: CardHistoryEntry[]
  created_at?: string | null
  updated_at?: string | null
}

export type KnowledgeFactCategory = 'identity' | 'skill' | 'passive' | 'equipment' | 'story' | 'suspicion'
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
  learned_star_time?: StarTime
  learned_star_timestamp?: number
  is_suspected?: boolean
}

export interface CharacterCardChange {
  section: string
  value: string
  action: string
  status: CardEntryStatus
}

export interface AdventurerUser {
  sub: string
  name: string
  email: string
  picture: string
  idToken: string
}

export interface VisibleLocationObject {
  id: string
  entity_type: string
  name: string
  translations?: Record<string, string>
  status: string
  placement_state?: string
  effective_star_timestamp?: number
}

export interface LocationVisual {
  id: string
  world_id?: string
  location_id: string
  entity_state_id?: string | null
  status: string
  image_url: string
  effective_star_timestamp: number
  source_message_id?: string | null
  created_at?: string | null
}

export interface SceneSnapshot {
  world_id?: string
  location_id?: string
  location: string
  location_translations?: Record<string, string>
  location_subtitle?: string
  location_subtitle_translations?: Record<string, string>
  location_description?: string
  map_icon?: string
  pos_x?: number
  pos_y?: number
  pos_z?: number
  center_x?: number
  center_y?: number
  center_z?: number
  last_heading?: string
  travel_mode?: string
  location_status?: string
  location_status_label?: string
  location_summary?: string
  location_visual_url?: string
  visible_objects?: VisibleLocationObject[]
  weather: string
  time_of_day: string
  atmosphere: string
  star_time?: StarTime
  star_timestamp?: number
  season?: string
  region_id?: string
  region_name?: string
  calendar_id?: string
  calendar_name?: string
  calendar_year_offset?: number
  local_year?: number
  beat_type?: BeatType | string
}

export interface TimeAdvanceOption {
  id: string
  label: string
  star_time: StarTime
  months?: number
  days?: number
  hours?: number
  next_morning?: boolean
  keep_current?: boolean
}

export interface TimeAdvanceConfirmation {
  pending_id: string
  character_id?: string
  sender_id?: string
  sender_name?: string
  original_text: string
  reason: string
  current_time: StarTime
  suggested_time: StarTime
  options: TimeAdvanceOption[]
  chosen_option_id?: string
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
export type BeatType = 'narrator' | 'dialogue' | 'action_only' | 'interrupt'
export type ComposerSegmentKind = 'me' | 'action' | 'narrator' | 'npc' | 'gm'

export interface ComposerSegment {
  kind: ComposerSegmentKind
  speaker_id?: string
  speaker_name?: string
  content: string
}

export interface ActorAvatar {
  id: string
  actor_type?: 'npc' | 'character' | string
  actor_id?: string
  npc_id?: string
  effective_star_time?: StarTime | null
  effective_star_timestamp: number
  image_url: string
  appearance_delta?: string | null
  trigger_reason: 'initial_spawn' | 'equipment_changed' | 'appearance_changed' | string
  source_message_id?: string | null
  created_at?: string | null
}

export type NpcAvatar = ActorAvatar

export interface CoLocatedTraveler {
  character_id: string
  display_label: string
  known_name?: string
  race: string
  gender?: string
  body_type?: string
  appearance_summary: string
  avatar_url?: string
  avatars?: ActorAvatar[]
  star_timestamp: number
  star_time?: StarTime | null
  location: string
  location_id?: string
  circle_id?: string
  status: 'in_your_circle' | 'knocking_you' | 'outgoing_knock' | 'in_other_circle' | 'solo' | string
  invite_id?: string
  pending_approvals?: number
  total_approvals?: number
}

export interface CircleMember {
  character_id: string
  display_label: string
  avatar_url?: string
}

export interface ConversationCircle {
  id: string
  room_id: string
  world_id: string
  location_id?: string
  location: string
  member_ids: string[]
  sync_star_timestamp: number
  sync_star_time: StarTime
  updated_at?: string
}

export interface CircleKnockInvite {
  id: string
  room_id: string
  world_id: string
  location_id?: string
  location: string
  initiator_id: string
  initiator_label?: string
  target_id: string
  target_circle_id?: string
  approver_ids: string[]
  approved_by: Record<string, boolean>
  knock_message?: string
  knock_locale?: string
  initiator_star_timestamp: number
  created_at: string
}

export interface ChatMessageItem {
  id: string
  room_id: string
  sender_type: SenderType
  entry_type?: string
  beat_type?: BeatType
  sender_id: string
  sender_name: string
  sender_avatar_url?: string | null
  star_timestamp?: number
  content: string
  source_locale?: string
  original_content?: string | null
  canonical_content?: string
  locale?: string
  is_translated?: boolean
  translation_pending?: boolean
  scene_snapshot?: SceneSnapshot | null
  created_at: string
  streaming?: boolean
  llm_provider?: string
  llm_model?: string
  llm_fallback?: boolean
}

export interface NpcNameTimelineEntry {
  effective_star_timestamp: number
  name: string
  canonical_name?: string
  translations?: Record<string, string>
  aliases?: string[]
  source_message_id?: string
}

export type NpcErrandStatus =
  | 'traveling_to_errand'
  | 'at_errand'
  | 'traveling_to_reunion'
  | 'waiting_reunion'
  | 'timed_out'

export interface NpcErrandView {
  status: NpcErrandStatus | string
  errand_location?: string
  errand_location_translations?: Record<string, string>
  reunion_location?: string
  reunion_location_translations?: Record<string, string>
}

export interface NpcProfile {
  id: string
  canonicalName?: string
  name: string
  translations?: Record<string, string>
  aliases?: string[]
  nameTimeline?: NpcNameTimelineEntry[]
  race: string
  entity_kind?: string
  can_speak?: boolean
  avatar: string
  avatars?: NpcAvatar[]
  badgeColor: string
  bio: string
  mobility?: 'anchored' | 'companion' | 'transient'
  homeLocation?: string
  appearanceSummary?: string
  appearanceTranslations?: Record<string, string>
  isActive?: boolean
  isEngaged?: boolean
  sceneTier?: 'focus' | 'nearby' | 'departed' | 'errand'
  errand?: NpcErrandView
  discoveredStarTimestamp?: number
  departedStarTimestamp?: number
  canEdit?: boolean
  knownByViewer?: boolean
  gender?: string
  bodyType?: string
  sizeTier?: string
}

export interface RawRoomNpc {
  id: string
  canonical_name?: string
  name: string
  translations?: Record<string, string>
  aliases?: string[]
  name_timeline?: NpcNameTimelineEntry[]
  race?: string
  gender?: string
  body_type?: string
  size_tier?: string
  entity_kind?: string
  can_speak?: boolean
  avatar_url?: string
  avatars?: NpcAvatar[]
  mobility?: string
  home_location?: string
  appearance_summary?: string
  appearance_translations?: Record<string, string>
  is_active?: boolean
  is_engaged?: boolean
  scene_tier?: 'focus' | 'nearby' | 'departed' | 'errand' | string
  errand?: NpcErrandView
  discovered_star_timestamp?: number
  departed_star_timestamp?: number
  can_edit?: boolean
  known_by_viewer?: boolean
}

export interface WSEventPayload {
  type: string
  room_id?: string
  message_id?: string
  message_ids?: string[]
  sender_type?: SenderType
  entry_type?: string
  beat_type?: BeatType
  sender_id?: string
  sender_name?: string
  sender_avatar_url?: string
  actor_type?: string
  actor_id?: string
  npc_id?: string
  canonical_name?: string
  aliases?: string[]
  name_timeline?: NpcNameTimelineEntry[]
  appearance_summary?: string
  appearance_translations?: Record<string, string>
  witness_character_ids?: string[]
  translations?: Record<string, string>
  avatar?: ActorAvatar
  avatar_url?: string
  location_id?: string
  location_visual?: LocationVisual
  image_url?: string
  effective_star_timestamp?: number
  star_timestamp?: number
  character_id?: string
  target_character_id?: string
  invite_id?: string
  knock_message?: string
  notice?: string
  travelers?: CoLocatedTraveler[]
  circle?: ConversationCircle | null
  circle_members?: CircleMember[]
  pending_invites?: CircleKnockInvite[]
  outgoing_invite?: CircleKnockInvite | null
  character_name?: string
  visibility_profile?: VisibilityProfile
  identity_card?: IdentityCard
  assets?: CharacterAssetsPayload
  changes?: CharacterCardChange[]
  npc_knowledge_added?: NpcCharacterKnowledge[]
  content?: string
  segments?: ComposerSegment[]
  silent_mode?: boolean
  original_content?: string
  canonical_content?: string
  source_locale?: string
  locale?: string
  is_translated?: boolean
  translation_pending?: boolean
  chunk?: string
  scene?: SceneSnapshot
  npcs?: RawRoomNpc[]
  location_history?: string[]
  transition_reason?: string
  time_confirmation?: TimeAdvanceConfirmation
  creation_confirmation?: CreationPromptConfirmation
  creation_resolution?: CreationPromptResolution
  calendar_id?: string
  llm?: LLMStatusSnapshot
  llm_provider?: string
  llm_model?: string
  llm_fallback?: boolean
  turn_state?: 'thinking' | 'waiting_gpu' | 'idle'
  turn_reason?: string
  created_at?: string
  error?: string
}

export interface AppearanceTemplateOption {
  key: string
  label: string
  notes: string
}

export const APPEARANCE_TEMPLATES: AppearanceTemplateOption[] = [
  { key: 'ordinary', label: '一般長相（預設）', notes: '一般長相' },
  { key: 'stunning', label: '出眾容貌', notes: '出眾容貌，清冽絕美令人過目難忘' },
  { key: 'travel_worn', label: '風塵旅裝', notes: '風塵僕僕的旅裝，神色平靜' },
  { key: 'noble_refined', label: '講究微光', notes: '衣著整潔考究、舉止帶著微光般的貴氣' },
  { key: 'mysterious_hooded', label: '深色兜帽', notes: '身披深色兜帽斗篷，神態低調難測' },
  { key: 'rugged_mercenary', label: '歷練風霜', notes: '眉宇間帶著歷練風霜的粗獷輪廓' },
]

export interface RaceProfileOption {
  name: string
  tagline: string
  visibleTraits: string
  loreHint: string
}

export const RACE_PROFILES: RaceProfileOption[] = [
  {
    name: '人類',
    tagline: '平凡多樣・適應力強',
    visibleTraits: '五官與身形貼近常人，常見黑髮或栗棕髮與深色雙瞳，無尖耳或鱗片等異族標記。',
    loreHint: '遍佈各大王國與酒館的常見旅人，不靠天生異能立足，全憑歷練、技藝與故事寫出傳奇。',
  },
  {
    name: '精靈',
    tagline: '長壽優雅・森野靈氣',
    visibleTraits: '修長尖耳、清冽勻稱的五官輪廓，髮色多偏向銀白、亞麻金或翠綠，舉止輕盈從容。',
    loreHint: '天性敏銳且壽命遠勝常人，對自然魔力與古老歌謠有深厚感知，常帶有一分疏離與沉靜。',
  },
  {
    name: '半精靈',
    tagline: '雙脈交會・剛柔並濟',
    visibleTraits: '耳尖略呈微弧尖形、輪廓柔和立體，兼有精靈的靈氣與人類的親和感。',
    loreHint: '游走於人類城鎮與精靈聚落之間的旅者，既懂得世俗人情，也保留了對風與林木的微弱感應。',
  },
  {
    name: '矮人',
    tagline: '鋼鐵鍛魂・堅實敦厚',
    visibleTraits: '身形結實敦厚、肩背寬闊，多蓄濃密絡腮鬍或厚實編辮，雙手佈滿鍛打與勞作痕跡。',
    loreHint: '重視承諾與工藝的山地子民，天生親近鍛鐵、礦石與烈酒，在酒館裡往往是最直爽可靠的存在。',
  },
  {
    name: '獸人',
    tagline: '荒原血性・剛猛無畏',
    visibleTraits: '體格高大健壯，下顎微露犬齒、膚色偏灰綠或古銅，眉骨與肩線粗獷剛硬。',
    loreHint: '崇尚力量、榮譽與直覺的戰士血脈，初見常令人敬畏三分，但對認可的同伴極為忠誠。',
  },
  {
    name: '龍裔',
    tagline: '古龍餘韻・威嚴熾烈',
    visibleTraits: '臉頰、頸側或手背覆有細緻龍鱗紋理，瞳孔呈金色或琥珀色豎瞳，神態沉穩威嚴。',
    loreHint: '體內流淌遠古龍族稀薄血脈的後裔，自帶令常人側目的異質威壓，舉手投足隱含元素共鳴。',
  },
  {
    name: '星詠混血',
    tagline: '星塵血脈・靈視微光',
    visibleTraits: '瞳孔深處隱約流轉星塵般的銀藍或紫金微光，髮絲偶夾一縷銀白，眉心或鎖骨常帶有淡微星紋印記。',
    loreHint: '人類或精靈與星界詠唱者血脈交織的後裔，對星象與魔力波動格外敏銳；整體輪廓仍接近常人，若刻意壓低兜帽或遮掩印記亦能低調融入人群。',
  },
]

export const RACE_WHITELIST: string[] = RACE_PROFILES.map((race) => race.name)

export function getRaceProfile(race?: string | null): RaceProfileOption {
  const normalized = typeof race === 'string' ? race.trim() : ''
  return RACE_PROFILES.find((item) => item.name === normalized) ?? RACE_PROFILES[0]!
}
export const GENDER_WHITELIST: string[] = ['未指定', '男性', '女性', '中性']
export const BODY_TYPE_WHITELIST: string[] = ['一般體型', '纖細', '勻稱', '高大結實', '嬌小靈巧', '壯碩', '修長']
export const VISIBLE_EQUIPMENT_WHITELIST: string[] = [
  '木製旅杖',
  '麻布行囊',
  '防風銅提燈',
  '略微生鏽的鐵錘',
  '刻有聖徽的舊斗篷',
  '舊草藥皮囊',
]

export function normalizeCardEntries(raw: unknown): CardEntry[] {
  if (!Array.isArray(raw)) return []
  const out: CardEntry[] = []
  for (const item of raw) {
    if (typeof item === 'string') {
      const value = item.trim()
      if (value) {
        out.push({ value, status: 'confirmed', recorded_at: null, recorded_star_time: null, note: null })
      }
      continue
    }
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>
      const value = typeof rec.value === 'string' ? rec.value.trim() : ''
      if (!value) continue
      const rawStatus = typeof rec.status === 'string' ? rec.status : 'confirmed'
      const status: CardEntryStatus =
        rawStatus === 'suspected' || rawStatus === 'historical' ? rawStatus : 'confirmed'
      const rawStar = rec.recorded_star_time && typeof rec.recorded_star_time === 'object'
        ? (rec.recorded_star_time as StarTime)
        : null
      out.push({
        value,
        status,
        recorded_at: typeof rec.recorded_at === 'string' && rec.recorded_at.trim() ? rec.recorded_at : null,
        recorded_star_time: rawStar,
        note: typeof rec.note === 'string' && rec.note.trim() ? rec.note : null,
      })
    }
  }
  return out
}

export function normalizePlayerCharacter(raw: PlayerCharacter): PlayerCharacter {
  const vis = (raw.visibility_profile ?? {}) as unknown as Record<string, unknown>
  const card = (raw.identity_card ?? {}) as unknown as Record<string, unknown>
  const appearance = typeof vis.appearance_notes === 'string' && vis.appearance_notes.trim()
    ? vis.appearance_notes.trim()
    : '一般長相'

  const rawAvatars = Array.isArray(raw.avatars)
    ? [...raw.avatars].sort((a, b) => a.effective_star_timestamp - b.effective_star_timestamp || a.id.localeCompare(b.id))
    : undefined
  const resolvedAvatarUrl =
    resolveActorAvatarAtTimestamp(rawAvatars, raw.current_star_timestamp, raw.avatar_url) ??
    (raw.avatar_url || null)

  return {
    ...raw,
    name: raw.name?.trim() || '無名旅人',
    avatar_url: resolvedAvatarUrl,
    avatars: rawAvatars,
    wallets: Array.isArray(raw.wallets) ? raw.wallets : [],
    inventories: Array.isArray(raw.inventories) ? raw.inventories : [],
    visibility_profile: {
      race: typeof vis.race === 'string' && vis.race.trim() ? vis.race.trim() : '人類',
      gender: typeof vis.gender === 'string' && vis.gender.trim() ? vis.gender.trim() : '未指定',
      body_type: typeof vis.body_type === 'string' ? vis.body_type.trim() : '一般體型',
      appearance_template:
        typeof vis.appearance_template === 'string' && vis.appearance_template.trim()
          ? vis.appearance_template.trim()
          : raw.appearance_template || 'ordinary',
      appearance_notes: appearance,
      ...(typeof vis.appearance_notes_en === 'string' && vis.appearance_notes_en.trim()
        ? { appearance_notes_en: vis.appearance_notes_en.trim() }
        : {}),
      ...(vis.appearance_translations && typeof vis.appearance_translations === 'object'
        ? { appearance_translations: vis.appearance_translations as Record<string, string> }
        : {}),
      visible_equipment: normalizeCardEntries(vis.visible_equipment),
    },
    identity_card: {
      names: normalizeCardEntries(card.names),
      origins: normalizeCardEntries(card.origins),
      titles: normalizeCardEntries(card.titles),
      skills: normalizeCardEntries(card.skills),
      passives: normalizeCardEntries(card.passives),
      items: normalizeCardEntries(card.items),
      backstory: typeof card.backstory === 'string' ? card.backstory : '',
    },
  }
}

export const KNOWLEDGE_CATEGORY_LABELS: Record<KnowledgeFactCategory, string> = {
  identity: '身分／稱號',
  skill: '武技／魔法',
  passive: '被動特質',
  equipment: '物品／裝備',
  story: '背景故事',
  suspicion: '懷疑／矛盾',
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
    canonicalName: 'Innkeeper · Irene',
    name: '老闆娘・艾琳',
    translations: {
      en: 'Innkeeper · Irene',
      'zh-TW': '老闆娘・艾琳',
      'zh-CN': '老板娘・艾琳',
      ja: '女将・アイリーン',
      ko: '여주인 · 아이린',
      es: 'Posadera · Irene',
      'pt-BR': 'Estalajadeira · Irene',
      fr: 'Aubergiste · Irène',
      de: 'Wirtin · Irene',
      ru: 'Хозяйка · Ирен',
      id: 'Pemilik Kedai · Irene',
    },
    race: '人類',
    avatar: 'https://cdn.azurlane.uk/npcs/npc-innkeeper/0_initial.jpg',
    avatars: [
      {
        id: '01JFAVATAR0000000000000001',
        npc_id: 'npc-innkeeper',
        effective_star_timestamp: 0,
        image_url: 'https://cdn.azurlane.uk/npcs/npc-innkeeper/0_initial.jpg',
        appearance_delta: 'Initial baseline appearance',
        trigger_reason: 'initial_spawn',
      },
    ],
    badgeColor: '#e09145',
    bio: '繫著亞麻圍裙、神色溫暖幹練的酒館女主人。',
    appearanceSummary: '繫著亞麻圍裙、神色溫暖幹練的酒館女主人。',
    mobility: 'anchored',
    homeLocation: '港邊酒館',
    isActive: true,
    isEngaged: true,
  },
  {
    id: 'npc-knight',
    canonicalName: 'Wandering Blade · Raine',
    name: '流浪劍士・雷恩',
    translations: {
      en: 'Wandering Blade · Raine',
      'zh-TW': '流浪劍士・雷恩',
      'zh-CN': '流浪剑士・雷恩',
      ja: '流浪の剣士・レイン',
      ko: '방랑 검사 · 레인',
      es: 'Espadachín Errante · Raine',
      'pt-BR': 'Espadachim Errante · Raine',
      fr: 'Épéiste Errant · Raine',
      de: 'Wandernder Schwertkämpfer · Raine',
      ru: 'Странствующий мечник · Рейн',
      id: 'Pendekar Pengembara · Raine',
    },
    race: '半精靈',
    avatar: 'https://cdn.azurlane.uk/npcs/npc-knight/0_initial.jpg',
    avatars: [
      {
        id: '01JFAVATAR0000000000000002',
        npc_id: 'npc-knight',
        effective_star_timestamp: 0,
        image_url: 'https://cdn.azurlane.uk/npcs/npc-knight/0_initial.jpg',
        appearance_delta: 'Initial baseline appearance',
        trigger_reason: 'initial_spawn',
      },
    ],
    badgeColor: '#4cc9f0',
    bio: '身披深藍旅袍、腰佩微光符文長劍的半精靈劍士。',
    appearanceSummary: '身披深藍旅袍、腰佩微光符文長劍的半精靈劍士。',
    mobility: 'anchored',
    homeLocation: '港邊酒館',
    isActive: true,
    isEngaged: true,
  },
]

export function resolveActorAvatarAtTimestamp(
  avatars: ActorAvatar[] | undefined,
  starTimestamp?: number | null,
  fallbackUrl?: string | null,
): string | null {
  if (Array.isArray(avatars) && avatars.length > 0) {
    const cap =
      typeof starTimestamp === 'number' && Number.isFinite(starTimestamp) && starTimestamp >= 0
        ? starTimestamp
        : Number.MAX_SAFE_INTEGER
    const eligible = avatars
      .filter((av) => av.effective_star_timestamp <= cap && av.image_url)
      .sort((a, b) => {
        if (a.effective_star_timestamp !== b.effective_star_timestamp) {
          return a.effective_star_timestamp - b.effective_star_timestamp
        }
        return a.id.localeCompare(b.id)
      })
    if (eligible.length > 0) {
      return eligible[eligible.length - 1]!.image_url
    }
    // If avatars timeline exists for this actor but all entries are strictly in the future, do not leak fallback
    return null
  }
  return fallbackUrl && fallbackUrl.trim() ? fallbackUrl.trim() : null
}

export const resolveNpcAvatarAtTimestamp = resolveActorAvatarAtTimestamp

export function normalizeRoomNpc(raw: RawRoomNpc): NpcProfile {
  const known = TAVERN_NPCS.find((n) => n.id === raw.id)
  const rawAvatars = Array.isArray(raw.avatars)
    ? [...raw.avatars].sort((a, b) => a.effective_star_timestamp - b.effective_star_timestamp || a.id.localeCompare(b.id))
    : undefined
  const avatars = rawAvatars && rawAvatars.length > 0 ? rawAvatars : raw.avatars === undefined ? known?.avatars : []
  const resolvedAvatar =
    raw.avatar_url ||
    resolveNpcAvatarAtTimestamp(avatars, undefined, raw.avatars === undefined ? known?.avatar : '') ||
    ''

  const sceneTier: NpcProfile['sceneTier'] =
    raw.scene_tier === 'errand' || Boolean(raw.errand)
      ? 'errand'
      : raw.scene_tier === 'nearby'
        ? 'nearby'
        : raw.scene_tier === 'departed'
          ? 'departed'
          : raw.is_active === false
            ? undefined
            : 'focus'

  return {
    id: raw.id,
    canonicalName: raw.canonical_name?.trim() || known?.canonicalName,
    name: raw.name || known?.name || '無名旅伴',
    translations: raw.translations && Object.keys(raw.translations).length > 0 ? raw.translations : known?.translations,
    aliases: Array.isArray(raw.aliases) && raw.aliases.length > 0 ? raw.aliases : undefined,
    nameTimeline: Array.isArray(raw.name_timeline) && raw.name_timeline.length > 0 ? raw.name_timeline : undefined,
    race: raw.race || known?.race || '人類',
    entity_kind: raw.entity_kind || 'sentient',
    can_speak: raw.can_speak ?? raw.entity_kind !== 'creature',
    avatar: resolvedAvatar,
    avatars,
    badgeColor: known?.badgeColor || '#a78bfa',
    // Strictly visible appearance summary only—never leak persona_prompt, rpg_class, life_goal, or suspicion_level
    bio: raw.appearance_summary || known?.appearanceSummary || '',
    mobility:
      raw.mobility === 'companion'
        ? 'companion'
        : raw.mobility === 'transient'
          ? 'transient'
          : known?.mobility || 'anchored',
    homeLocation: raw.home_location || known?.homeLocation,
    appearanceSummary: raw.appearance_summary || known?.appearanceSummary,
    appearanceTranslations:
      raw.appearance_translations && Object.keys(raw.appearance_translations).length > 0
        ? raw.appearance_translations
        : undefined,
    isActive: raw.is_active ?? true,
    isEngaged: raw.is_engaged ?? true,
    sceneTier,
    errand: raw.errand,
    discoveredStarTimestamp: raw.discovered_star_timestamp,
    departedStarTimestamp: raw.departed_star_timestamp,
    canEdit: Boolean(raw.can_edit),
    knownByViewer: raw.known_by_viewer ?? true,
    gender: raw.gender,
    bodyType: raw.body_type,
    sizeTier: raw.size_tier,
  }
}

export type StorybookEntityType = 'character' | 'npc'
export type StorybookEntryType = 'narration' | 'action' | 'dialogue' | 'world_event'

export interface StorybookProfile {
  entity_type: StorybookEntityType
  entity_id: string
  world_id: string
  name: string
  canonical_name?: string | null
  translations?: Record<string, string> | null
  aliases?: string[] | null
  race: string
  gender?: string
  body_type?: string
  appearance_summary: string
  appearance_translations?: Record<string, string> | null
  avatar_url?: string | null
  avatars?: NpcAvatar[]
  mobility?: string
  home_location?: string
  starting_star_time?: StarTime | null
  current_star_time?: StarTime | null
  current_star_timestamp?: number
  chapter_count?: number
  entry_count?: number
  latest_star_timestamp?: number
  is_owner?: boolean
  is_favorited?: boolean
  favorited_updated_at?: number
  last_read_message_id?: string | null
  last_read_star_timestamp?: number | null
  last_read_chapter_id?: string | null
  progress_updated_at?: number
  manual_bookmark_count?: number
  latest_bookmark_updated_at?: number
}

export interface StorybookReadingState {
  entity_type: StorybookEntityType
  entity_id: string
  world_id: string
  is_favorited: boolean
  favorited_updated_at: number
  last_read_message_id: string | null
  last_read_star_timestamp: number | null
  last_read_chapter_id: string | null
  progress_updated_at: number
}

export interface StorybookBookmark {
  id: string
  entity_type: StorybookEntityType
  entity_id: string
  world_id: string
  message_id: string
  chapter_id?: string | null
  star_timestamp: number
  note?: string | null
  excerpt?: string | null
  updated_at: number
}

export interface StorybookChapter {
  id: string
  world_id: string
  room_id?: string | null
  character_id?: string | null
  location_id?: string | null
  location_name?: string | null
  title: string
  title_canonical?: string | null
  title_custom?: string | null
  is_custom_title: boolean
  is_virtual_past_notes: boolean
  can_rename: boolean
  start_star_timestamp: number
  end_star_timestamp: number
  start_star_time?: StarTime | null
  end_star_time?: StarTime | null
  avatar_url?: string | null
  entry_count: number
}

export interface StorybookEntry {
  id: string
  chapter_id?: string | null
  entry_type: StorybookEntryType
  beat_type?: string | null
  participant_role: 'speaker' | 'present' | string
  sender_type: SenderType
  sender_id: string
  sender_name?: string | null
  sender_avatar_url?: string | null
  content: string
  source_locale: string
  original_content?: string | null
  canonical_content?: string
  locale: string
  is_translated: boolean
  translation_pending: boolean
  star_timestamp: number
  star_time?: StarTime | null
  location_name?: string | null
  location_status?: string | null
  created_at: string
}

export interface StorybookMilestone {
  id: string
  kind: 'knowledge' | 'world_event' | string
  fact_category?: string
  summary: string
  target_character_id?: string
  target_character_name?: string
  source_type?: string
  is_suspected?: boolean
  entity_type?: string
  entity_id?: string
  status?: string
  star_timestamp: number
  star_time?: StarTime | null
}

export interface StorybookCursor {
  after_star_ts: number
  after_id: string
}

export interface StorybookDirectoryResponse {
  data: StorybookProfile[]
  meta: {
    world_id: string
    locale: string
    total: number
  }
}

export interface StorybookDetailResponse {
  data: {
    profile: StorybookProfile
    chapters: StorybookChapter[]
    entries: StorybookEntry[]
    milestones: StorybookMilestone[]
    reading_state?: StorybookReadingState | null
    bookmarks?: StorybookBookmark[]
  }
  meta: {
    world_id: string
    entity_type: StorybookEntityType
    entity_id: string
    locale: string
    chapter_id?: string | null
    has_more: boolean
    next_cursor: StorybookCursor | null
  }
}

export interface StorybookShelfSyncResponse {
  data: {
    reading_states: StorybookReadingState[]
    bookmarks: StorybookBookmark[]
  }
}

export function normalizeRoomNpcs(rawList: unknown): NpcProfile[] {
  if (!Array.isArray(rawList)) return []
  return rawList
    .filter((item): item is RawRoomNpc => Boolean(item && typeof item === 'object' && 'id' in item))
    .map(normalizeRoomNpc)
    .filter((npc) => npc.isActive !== false || npc.sceneTier === 'departed' || npc.sceneTier === 'errand')
}
