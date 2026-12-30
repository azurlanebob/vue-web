export interface AdminAnchorCharacter {
  id: string
  name: string
  user_sub: string
  starting_location: string
  current_star_timestamp: number
  current_star_time: Record<string, number>
  current_star_label: string
  pos_x: number
  pos_y: number
  pos_z: number
}

export interface AdminAnchorState {
  mode: 'character' | 'timestamp' | 'omniscient'
  is_omniscient: boolean
  world_id: string
  as_of_character_id: string | null
  as_of_character: AdminAnchorCharacter | null
  as_of_star_timestamp: number | null
  as_of_star_time: Record<string, number> | null
  as_of_star_label: string
  sort_by: 'star_time' | 'created_at'
}

export interface AdminLifespanSnapshot {
  age_at_spawn: number | null
  age_at_anchor: number
  age_at_anchor_years: number
  adult_age: number
  is_adult: boolean
  growth_stage: 'growing' | 'adult'
  growth_progress_pct: number
  birth_star_timestamp: number | null
  birth_star_time: Record<string, number> | null
  birth_star_label: string | null
  natural_lifespan_years: number
  expected_death_star_timestamp: number | null
  expected_death_star_time: Record<string, number> | null
  expected_death_star_label: string | null
  death_star_timestamp: number | null
  death_star_time: Record<string, number> | null
  death_star_label: string | null
  remaining_years: number
  lifespan_progress_pct: number
  mortality_status: 'alive' | 'natural_death' | 'story_death'
  death_summary: string | null
}

export interface AdminErrandProgress {
  phase: 'traveling_to_errand' | 'at_errand' | 'returning_to_reunion' | 'waiting_reunion' | 'timed_out'
  progress_pct: number
  owner_character_id: string | null
  errand_type: string
  errand_location_id: string | null
  errand_location_name: string | null
  reunion_location_id: string | null
  reunion_location_name: string | null
  item_id: string | null
  item_name: string | null
  entrusted_amount: number
  repair_cost: number
  currency_id: string | null
  t_split: number
  t_split_label: string
  t_arrive_errand: number
  t_arrive_label: string
  t_leave_errand: number
  t_leave_label: string
  t_reunion: number
  t_reunion_label: string
  t_timeout: number
  t_timeout_label: string
}

export interface AdminPersonalityProfile {
  courage: number
  suspicion: number
  proactivity: number
  altruism: number
  extroversion: number
  directness: number
  integrity: number
  has_integrity: boolean
  rpg_class?: string
  traits?: string[]
  surface_persona?: string
  anomalies?: Array<Record<string, unknown> | string>
}

export interface AdminEffectivePersonality {
  affinity_mod: number
  courage: number
  suspicion: number
  proactivity: number
  altruism: number
  extroversion: number
  directness: number
  integrity: number
}

export interface AdminNpcSummary {
  id: string
  world_id: string
  canonical_name: string
  base_name: string
  effective_name: string
  effective_canonical_name: string
  identity_isolated_reason: string | null
  translations: Record<string, string>
  aliases: string[]
  entity_kind: 'sentient' | 'creature'
  can_speak: boolean
  race: string
  gender: string
  body_type: string
  size_tier: string
  rpg_class: string
  mobility: string
  companion_tier: string | null
  companion_purpose: string | null
  is_dynamic: boolean
  home_location: string
  effective_location_id: string | null
  effective_location_name: string | null
  presence_status: string
  filter_status: 'present' | 'errand' | 'departed' | 'dead'
  errand_projection: AdminErrandProgress | null
  lifespan: AdminLifespanSnapshot
  avatar_url: string | null
  visual_seed: number | null
  appearance_summary: string
  personality_profile: AdminPersonalityProfile
  charm_profile: {
    base_allure: number | null
    base_presence: number | null
    base_threat: number | null
  }
  mobility_profile: Record<string, unknown> | null
  current_activity: string | null
  activity_state: string | null
  life_goal: string | null
  short_term_goal: string | null
  counts: {
    relationships: number
    knowledge: number
    wallets: number
    held_items: number
    messages: number
  }
  created_at: string | null
  updated_at: string | null
}

export interface AdminNpcListResponse {
  meta: {
    world_id: string
    anchor: AdminAnchorState
    characters: AdminAnchorCharacter[]
    worlds: Array<{ id: string; name: string }>
    counts: {
      total: number
      sentient: number
      creature: number
      characters?: number
      present: number
      errand: number
      departed: number
      dead: number
    }
  }
  data: AdminNpcSummary[]
}

export interface AdminAttributeStat {
  base: number
  training_delta: number
  training_cap: number
  natural: number
  external_bonus: number
  effective: number
}

export interface AdminRelationshipEntry {
  id: string
  target_type: 'character' | 'npc'
  target_id: string
  target_name: string
  acquaintance_status: string
  affinity: number
  trust: number
  effective_personality: AdminEffectivePersonality
  evaluation_summary: string
  impression_tags: string[]
  active_agenda: string
  pending_hook: string
  pending_debt: number
  pending_debt_currency_id: string | null
  recent_thoughts: string[]
  last_interaction_star_timestamp: number
  last_interaction_star_label: string | null
  is_future: boolean
}

export interface AdminKnowledgeEntry {
  id: string
  target_character_id: string
  target_character_name: string
  visibility: string
  fact_category: string
  fact_content: string
  source_type: string
  source_actor_id: string | null
  source_actor_name: string
  room_id: string | null
  learned_star_timestamp: number
  learned_star_label: string
  created_at: string | null
  is_suspected: boolean
  is_future: boolean
  causal_status: 'active' | 'future_isolated'
}

export interface AdminDialogueEntry {
  id: string
  room_id: string
  character_id: string | null
  character_name: string | null
  sender_type: string
  entry_type: string
  sender_id: string
  sender_name: string
  source_locale: string
  original_content: string | null
  content: string
  internal_thought: string | null
  star_timestamp: number
  star_label: string
  created_at: string | null
  is_future: boolean
}

export interface AdminOwnerRef {
  owner_type: string
  owner_id: string
  label: string
}

export interface AdminItemHop {
  state_id: string
  inventory_id: string
  item_name: string
  status: string
  summary: string
  from_owner: AdminOwnerRef | null
  to_owner: AdminOwnerRef | null
  effective_star_timestamp: number
  effective_star_label: string
  created_at: string | null
  is_future: boolean
  references_this_npc: boolean
}

export interface AdminHistoricalItemGroup {
  inventory_id: string
  item_name: string
  category: string
  current_owner: AdminOwnerRef | null
  current_status: string
  condition_score: number | null
  currently_held_by_npc: boolean
  has_active_events_at_anchor: boolean
  only_future_events: boolean
  events: AdminItemHop[]
}

export interface AdminTimelineEvent {
  id: string
  category: string
  event_type: string
  title: string
  summary: string
  status: string
  star_timestamp: number
  star_time: Record<string, number>
  star_label: string
  created_at: string | null
  causal_character_id: string | null
  causal_character_name: string | null
  is_future: boolean
  causal_badge: 'ACTIVE_AT_T' | 'FUTURE_ISOLATED'
  payload: Record<string, unknown>
}

export interface AdminKeyframe {
  id: string
  category: string
  event_type: string
  label: string
  summary: string
  star_timestamp: number
  star_label: string
  is_future: boolean
}

export interface AdminNpcDetailResponse {
  meta: {
    world_id: string
    anchor: AdminAnchorState
    eval_star_timestamp: number
    eval_star_label: string
    available_characters: AdminAnchorCharacter[]
    keyframes: AdminKeyframe[]
  }
  snapshot: {
    identity: {
      id: string
      world_id: string
      entity_kind: 'sentient' | 'creature'
      can_speak: boolean
      canonical_name: string
      base_name: string
      effective_name: string
      effective_canonical_name: string
      identity_isolated_reason: string | null
      translations: Record<string, string>
      aliases: string[]
      race: string
      gender: string
      body_type: string
      size_tier: string
      rpg_class: string
      mobility: string
      companion_tier: string | null
      companion_purpose: string | null
      is_dynamic: boolean
      spawned_room_id: string | null
      home_location: string
      avatar_url: string | null
      visual_seed: number | null
    }
    presence: {
      status: string
      location_id: string | null
      location_name: string | null
      companion_character_id: string | null
      errand_progress: AdminErrandProgress | null
    }
    lifespan: AdminLifespanSnapshot
    physical: {
      adult_height_cm: number | null
      adult_weight_kg: number | null
      effective_height_cm: number | null
      effective_weight_kg: number | null
      appearance_profile: Record<string, unknown>
      mutable_appearance_at_anchor: Record<string, unknown> | null
      mutable_appearance_history: Array<Record<string, unknown>>
    }
    attributes: {
      has_explicit_base: boolean
      stats: Record<'strength' | 'constitution' | 'agility' | 'magic', AdminAttributeStat>
      active_external_labels: string[]
      external_bonuses: Array<Record<string, unknown>>
      training_records: Array<Record<string, unknown>>
    }
    charm_profile: {
      base_allure: number | null
      base_presence: number | null
      base_threat: number | null
    }
    mobility_profile: {
      is_mountable: boolean
      can_fly: boolean
      base_speed_m_per_min: number | null
      sprint_multiplier: number | null
      sprint_max_duration_minutes: number | null
      sprint_cooldown_minutes: number | null
      speed_variance_pct: number | null
      active_cooldown_until_star_timestamp: number | null
      active_cooldown_until_label: string | null
      is_on_cooldown_at_anchor: boolean
      cooldown_records: Array<Record<string, unknown>>
    }
    personality: AdminPersonalityProfile
    effective_personality_for_anchor: AdminEffectivePersonality | null
    goals_and_persona: {
      persona_prompt: string
      speaking_style: string
      outward_demeanor: string
      inner_motivation: string
      life_goal: string
      current_activity: string
      activity_state: string
      base_short_term_goal: string
      effective_short_term_goal: string
      appearance_summary_base: string
      effective_appearance_summary: string
      appearance_seed_prompt: string
      initial_attire_en: string
    }
    identity_records: Array<Record<string, unknown>>
    appearance_records: Array<Record<string, unknown>>
    avatars: Array<{
      id: string
      image_url: string
      visual_prompt: string
      appearance_delta: string | null
      trigger_reason: string
      effective_star_timestamp: number
      effective_star_label: string
      source_message_id: string | null
      created_at: string | null
      is_future: boolean
      is_active_at_anchor: boolean
    }>
    relationships: {
      character_relationships: AdminRelationshipEntry[]
      npc_relationships: AdminRelationshipEntry[]
    }
    knowledge: {
      grouped_by_character: Array<{
        character_id: string
        character_name: string
        entries: AdminKnowledgeEntry[]
      }>
      items: AdminKnowledgeEntry[]
    }
    dialogues_and_memories: {
      characters_interacted: Array<{ character_id: string; character_name: string }>
      dialogues: AdminDialogueEntry[]
      memory_summaries: Array<{
        id: string
        target_character_id: string
        character_name: string
        summary: string
        recent_events: Array<Record<string, unknown> | string>
        recent_window_size: number
        summarized_up_to_message_id: string | null
        summarized_up_to_star_timestamp: number
        summarized_up_to_star_label: string | null
        is_future: boolean
      }>
    }
    assets_and_trajectory: {
      wallets: Array<{
        id: string
        currency_id: string
        currency_code: string
        currency_name: string
        balance: number
        breakdown: Array<{ label?: string; amount?: number; key?: string }>
        updated_star_timestamp: number
      }>
      current_inventories: Array<{
        id: string
        template_id: string | null
        canonical_name: string
        original_name: string | null
        custom_name: string | null
        category: string
        quantity: number
        item_status: string
        condition_score: number | null
        is_trackable: boolean
        acquired_star_timestamp: number
        acquired_star_label: string
        is_future: boolean
      }>
      historical_items: AdminHistoricalItemGroup[]
      spatial_trajectory: Array<{
        id: string
        status: string
        presence_status: string | null
        location_id: string | null
        location_name: string | null
        companion_character_id: string | null
        companion_character_name: string | null
        errand: Record<string, unknown> | null
        summary: string
        causal_character_id: string | null
        causal_character_name: string | null
        effective_star_timestamp: number
        effective_star_label: string
        created_at: string | null
        is_future: boolean
      }>
    }
  }
  timeline_events: AdminTimelineEvent[]
}

export interface AdminItemProvenanceResponse {
  meta: {
    world_id: string
    as_of_star_timestamp: number | null
    sort_by: 'star_time' | 'created_at'
  }
  item: {
    id: string
    world_id: string
    template_id: string | null
    template_code: string | null
    canonical_name: string
    original_name: string | null
    custom_name: string | null
    category: string
    rarity_tier: string
    base_value: number
    quantity: number
    item_status: string
    condition_score: number | null
    is_trackable: boolean
    owner: AdminOwnerRef | null
    placement_state: string | null
    placement_note: string | null
    acquired_star_timestamp: number
    acquired_star_label: string
    terminated_star_timestamp: number | null
  }
  provenance: Array<{
    id: string
    status: string
    summary_en: string
    summary_original: string
    from_owner: AdminOwnerRef | null
    to_owner: AdminOwnerRef | null
    owner: AdminOwnerRef | null
    location_id: string | null
    location_name: string | null
    placement_state: string | null
    condition_score: number | null
    quantity: number | null
    causal_character_id: string | null
    causal_character_name: string | null
    effective_star_timestamp: number
    effective_star_label: string
    created_at: string | null
    is_future: boolean
  }>
}

export interface AdminPlayerCharacterSummary {
  id: string
  user_sub: string
  world_id: string
  name: string
  is_active: boolean
  race: string
  gender: string
  body_type: string
  appearance_template: string
  starting_location: string
  current_star_timestamp: number
  current_star_label: string
  adult_height_cm: number | null
  adult_weight_kg: number | null
  base_attributes: Record<string, number> | null
  lifespan: AdminLifespanSnapshot
  avatar_url: string | null
  counts: {
    wallets: number
    held_items: number
  }
  created_at: string | null
  updated_at: string | null
}

export interface AdminPlayerCharacterListResponse {
  meta: {
    world_id: string
    anchor: AdminAnchorState
    characters: AdminAnchorCharacter[]
    worlds: Array<{ id: string; name: string }>
    counts: {
      total: number
      sentient: number
      creature: number
      characters: number
      present: number
      errand: number
      departed: number
      dead: number
    }
  }
  data: AdminPlayerCharacterSummary[]
}

export interface AdminPlayerCharacterCardEntry {
  value: string
  status: string
  recorded_at?: string | null
  recorded_star_time?: Record<string, number> | null
  note?: string | null
}

export interface AdminPlayerCharacterDetailResponse {
  meta: {
    world_id: string
    anchor: AdminAnchorState
    eval_star_timestamp: number
    eval_star_label: string
    characters: AdminAnchorCharacter[]
    worlds: Array<{ id: string; name: string }>
    keyframes: Array<{
      kind: string
      label: string
      star_timestamp: number
      star_label: string
      is_future: boolean
    }>
  }
  snapshot: {
    identity: {
      id: string
      user_sub: string
      world_id: string
      name: string
      is_active: boolean
      race: string
      gender: string
      body_type: string
      appearance_template: string
      appearance_notes: string
      starting_location: string
      pos_x: number
      pos_y: number
      pos_z: number
      travel_mode: string
      starting_star_timestamp: number
      starting_star_label: string
      current_star_timestamp: number
      current_star_label: string
      appearance_seed_prompt: string
      visual_seed: number | null
      avatar_url: string | null
    }
    lifespan: AdminLifespanSnapshot
    physical: {
      adult_height_cm: number | null
      adult_weight_kg: number | null
      effective_height_cm: number | null
      effective_weight_kg: number | null
      appearance_profile: Record<string, unknown>
      mutable_appearance_at_anchor: Record<string, unknown> | null
      mutable_appearance_history: Array<Record<string, unknown>>
    }
    attributes: {
      has_explicit_base: boolean
      stats: Record<'strength' | 'constitution' | 'agility' | 'magic', AdminAttributeStat>
      active_external_labels: string[]
      external_bonuses: Array<{
        id: string
        source_label: string
        is_permanent: boolean
        effective_star_timestamp: number
        ends_at_star_timestamp: number | null
        is_future: boolean
        is_expired: boolean
        is_active: boolean
        bonuses: Record<'strength' | 'constitution' | 'agility' | 'magic', number>
      }>
      training_records: Array<Record<string, unknown>>
    }
    identity_card: {
      visible_equipment: AdminPlayerCharacterCardEntry[]
      names: AdminPlayerCharacterCardEntry[]
      origins: AdminPlayerCharacterCardEntry[]
      titles: AdminPlayerCharacterCardEntry[]
      skills: AdminPlayerCharacterCardEntry[]
      passives: AdminPlayerCharacterCardEntry[]
      items: AdminPlayerCharacterCardEntry[]
      backstory: string
      suspected_fields: Record<string, unknown>
      card_history: Array<Record<string, unknown>>
    }
    avatars: Array<{
      id: string
      image_url: string
      visual_prompt: string
      appearance_delta: string | null
      trigger_reason: string
      effective_star_timestamp: number
      effective_star_label: string
      source_message_id: string | null
      created_at: string | null
      is_future: boolean
      is_active_at_anchor: boolean
    }>
    assets: {
      wallets: Array<{
        id: string
        currency_id: string
        balance: number
        currency?: {
          code?: string
          name?: string
          symbol?: string
        } | null
        formatted?: string
      }>
      current_inventories: Array<{
        id: string
        canonical_name: string
        original_name: string | null
        custom_name: string | null
        category: string
        quantity: number
        item_status: string
        condition_score: number | null
        is_trackable: boolean
        acquired_star_timestamp: number
        acquired_star_label: string
        is_future: boolean
      }>
      historical_items: Array<{
        inventory_id: string
        item_name: string
        category: string
        current_status: string
        currently_held: boolean
        events: Array<{
          id: string
          inventory_id: string
          item_name: string
          status: string
          summary_en: string
          summary_original: string
          from_owner: AdminOwnerRef | null
          to_owner: AdminOwnerRef | null
          effective_star_timestamp: number
          effective_star_label: string
          created_at: string | null
          is_future: boolean
        }>
      }>
    }
    npc_relationships: Array<{
      npc_id: string
      npc_name: string
      acquaintance_status: string
      affinity: number
      trust: number
      evaluation_summary: string
      impression_tags: string[]
      active_agenda: string | null
      pending_hook: string | null
      pending_debt_amount: number
      pending_debt_currency_id: string | null
      recent_thoughts: string[]
      updated_at: string | null
    }>
    npc_knowledge: Array<{
      id: string
      npc_id: string
      npc_name: string
      fact_key: string
      fact_value: string
      is_suspected: boolean
      visibility: string
      source: string
      learned_star_timestamp: number
      learned_star_label: string
      created_at: string | null
      is_future: boolean
    }>
  }
  timeline_events: Array<{
    id: string
    category: string
    title: string
    summary: string
    star_timestamp: number
    star_label: string
    created_at: string | null
    is_future: boolean
    is_active_at_anchor: boolean
    causal_character_id: string | null
    causal_character_name: string | null
    payload: Record<string, unknown>
  }>
}
