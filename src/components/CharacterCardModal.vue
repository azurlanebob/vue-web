<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useLocale } from '@/composables/useLocale'
import {
  translateAppearanceLabel,
  translateAppearanceNotes,
  translateBodyType,
  translateCardField,
  translateCharacterName,
  translateCreationPeriod,
  translateEquipment,
  translateGender,
  translateImpressionHeading,
  translateLocationDisplay,
  translateNarrativeImpressions,
  translateStatureHeading,
  translateStatureImpression,
  translateAttributeHeading,
  translateAttributeTiers,
  translateMutableAppearanceHeading,
  translateMutableAppearanceSummary,
  translateOrigin,
  translateRaceInfo,
  translateSeason,
} from '@/i18n/gameTerms'
import {
  APPEARANCE_TEMPLATES,
  BODY_TYPE_WHITELIST,
  GENDER_WHITELIST,
  RACE_PROFILES,
  VISIBLE_EQUIPMENT_WHITELIST,
  type AdvancedCreationPreview,
  type CardEntry,
  type CreationTimePeriod,
  type PlayerCharacter,
  type StarTime,
  type VisibilityProfile,
  type WorldLocationOption,
  type WorldRaceConfig,
} from '@/types/rpg'
import {
  formatWalletBalance,
  resolveInventoryItemName,
  resolveInventoryStatusLabel,
} from '@/utils/currency'
import {
  computeBirthStarYear,
  CREATION_TIME_PERIODS,
  DEFAULT_CALENDARS,
  DEFAULT_STAR_TIME,
  formatStarTimePeriodBanner,
  formatStarTimeShort,
  formatStarYear,
  getCreationTimePeriodOption,
  getSeason,
  normalizeStarTime,
} from '@/utils/starCalendar'

const props = defineProps<{
  open: boolean
  mode: 'view' | 'create'
  character: PlayerCharacter | null
  saving: boolean
  resolvingSuspected?: boolean
  resolvingSuspectedTarget?: {
    characterId: string
    section: SuspectedSection
    value: string
    action: 'keep' | 'delete'
  } | null
  suspectedError?: string | null
  worldRaces?: WorldRaceConfig[]
  worldLocations?: WorldLocationOption[]
  previewing?: boolean
  previewError?: string | null
  previewResult?: AdvancedCreationPreview | null
}>()

type SuspectedSection =
  | 'visible_equipment'
  | 'names'
  | 'origins'
  | 'titles'
  | 'skills'
  | 'passives'
  | 'items'

const emit = defineEmits<{
  close: []
  preview: [
    payload: {
      world_id?: string
      description: string
      locale: string
      custom_race_requested: boolean
      explicit_overrides?: {
        race?: string
        gender?: string
        body_type?: string
        appearance_template?: string
        visible_equipment?: string[]
      }
    },
  ]
  'reset-preview': []
  create: [
    payload: {
      age: number
      time_period: CreationTimePeriod
      starting_star_time: StarTime
      starting_location?: string
      visibility_profile?: VisibilityProfile
      preview_token?: string
    },
  ]
  'resolve-suspected': [
    payload: {
      section: SuspectedSection
      value: string
      action: 'keep' | 'delete'
    },
  ]
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)
const advancedTextareaRef = ref<HTMLTextAreaElement | null>(null)
const { locale, storyMessages } = useLocale()
const tm = computed(() => storyMessages.value.modal)
const sm = computed(() => storyMessages.value.sidebar)

const formAge = ref<number>(20)
const formStartPeriod = ref<CreationTimePeriod>('morning')
const formStartTime = reactive<StarTime>({
  ...DEFAULT_STAR_TIME,
  hour: 8,
  minute: 0,
})
const formStartingLocationChoice = ref<string>('')
const formCustomStartingLocation = ref<string>('')
const CUSTOM_LOCATION_SENTINEL = '__custom__'

const presetLocationChoices = computed<WorldLocationOption[]>(() => {
  const incoming = (props.worldLocations ?? []).filter((loc) => !loc.is_dynamic && loc.name)
  if (incoming.length > 0) return incoming
  return [
    { id: 'loc-harbor-tavern', name: '港邊酒館', canonical_name: 'Harbor Tavern' },
    { id: 'loc-misty-forest', name: '迷霧森林', canonical_name: 'Misty Forest' },
    { id: 'loc-misty-elven-woods', name: '迷霧精靈林', canonical_name: 'Misty Elven Woods' },
    { id: 'loc-royal-magic-tower', name: '王都魔法塔', canonical_name: 'Royal Magic Tower' },
    { id: 'loc-new-farmstead', name: '新農場', canonical_name: 'New Farmstead' },
    { id: 'loc-blacksmith', name: '鐵匠鋪', canonical_name: 'Blacksmith' },
  ]
})

function formatLocationChoiceLabel(loc: WorldLocationOption): string {
  return translateLocationDisplay(loc.name, locale.value, loc.translations)
}

function resolvedStartingLocationInput(): string | undefined {
  if (formStartingLocationChoice.value === CUSTOM_LOCATION_SENTINEL) {
    const custom = formCustomStartingLocation.value.trim()
    return custom || undefined
  }
  const picked = formStartingLocationChoice.value.trim()
  return picked || undefined
}
const formVisibility = reactive<{
  race: string
  gender: string
  body_type: string
  appearance_template: string
  appearance_notes: string
  visible_equipment: string[]
}>({
  race: '人類',
  gender: '未指定',
  body_type: '一般體型',
  appearance_template: 'ordinary',
  appearance_notes: '一般長相',
  visible_equipment: [],
})

const customRaceMode = ref(false)
const advancedOpen = ref(false)
const advancedDescription = ref('')
const advancedValidationError = ref<string | null>(null)
const showHistoricalRecords = ref(false)
const confirmingDeleteKey = ref<string | null>(null)
const pendingSuspectedAction = ref<{ key: string; action: 'keep' | 'delete' } | null>(null)
const dirtyFlags = reactive({
  race: false,
  gender: false,
  body_type: false,
  appearance_template: false,
})

let pressedOutside = false

const raceChoices = computed<WorldRaceConfig[]>(() => {
  if (props.worldRaces && props.worldRaces.length > 0) {
    const playable = props.worldRaces.filter(
      (r) => r.playable !== false && r.entity_kind !== 'creature',
    )
    if (playable.length > 0) {
      return playable
    }
  }
  return RACE_PROFILES.map((r) => ({
    key: r.name,
    label: r.name,
    public_description: r.visibleTraits,
  }))
})

const CARD_SECTIONS = computed<
  {
    key: 'names' | 'origins' | 'titles' | 'skills' | 'passives' | 'items'
    label: string
    emptyText: string
  }[]
>(() => [
  { key: 'names', label: tm.value.secNamesLabel, emptyText: tm.value.secNamesEmpty },
  { key: 'origins', label: tm.value.secOriginsLabel, emptyText: tm.value.secOriginsEmpty },
  { key: 'titles', label: tm.value.secTitlesLabel, emptyText: tm.value.secTitlesEmpty },
  { key: 'skills', label: tm.value.secSkillsLabel, emptyText: tm.value.secSkillsEmpty },
  { key: 'passives', label: tm.value.secPassivesLabel, emptyText: tm.value.secPassivesEmpty },
  { key: 'items', label: tm.value.secItemsLabel, emptyText: tm.value.secItemsEmpty },
])

const selectedPeriodOption = computed(() =>
  getCreationTimePeriodOption(formStartPeriod.value),
)

const selectedRaceProfile = computed(() =>
  translateRaceInfo(formVisibility.race, locale.value, props.worldRaces),
)

const selectedAppearanceTemplate = computed(
  () =>
    APPEARANCE_TEMPLATES.find((t) => t.key === formVisibility.appearance_template) ??
    APPEARANCE_TEMPLATES[0]!,
)

const viewRaceProfile = computed(() =>
  translateRaceInfo(props.character?.visibility_profile.race, locale.value, props.worldRaces),
)

const viewAppearanceText = computed(() => {
  const vis = props.character?.visibility_profile
  if (!vis) return ''
  const keyOrNotes = vis.appearance_template === 'custom' ? vis.appearance_notes : (vis.appearance_template || vis.appearance_notes)
  return translateAppearanceNotes(keyOrNotes, locale.value, vis.appearance_translations)
})

const previewStartBanner = computed(() =>
  formatStarTimePeriodBanner(formStartTime, formStartPeriod.value, DEFAULT_CALENDARS[1], locale.value),
)

const previewBirthYear = computed(() =>
  computeBirthStarYear(formStartTime.year || DEFAULT_STAR_TIME.year, formAge.value || 1),
)

const historicalEntriesCount = computed(() => {
  const char = props.character
  if (!char) return 0
  let count = char.visibility_profile.visible_equipment.filter((e) => e.status === 'historical').length
  for (const sec of CARD_SECTIONS.value) {
    count += char.identity_card[sec.key].filter((e) => e.status === 'historical').length
  }
  count += char.card_history?.length ?? 0
  return count
})

const hasPastRecords = computed(() => historicalEntriesCount.value > 0)

const displayedVisibleEquipment = computed(() => {
  const list = props.character?.visibility_profile.visible_equipment ?? []
  return showHistoricalRecords.value ? list : list.filter((e) => e.status !== 'historical')
})

function displayedSectionEntries(key: 'names' | 'origins' | 'titles' | 'skills' | 'passives' | 'items'): CardEntry[] {
  const list = props.character?.identity_card[key] ?? []
  return showHistoricalRecords.value ? list : list.filter((e) => e.status !== 'historical')
}

const totalSuspectedCount = computed(() => {
  const char = props.character
  if (!char) return 0
  let count = char.visibility_profile.visible_equipment.filter((e) => e.status === 'suspected').length
  for (const sec of CARD_SECTIONS.value) {
    count += char.identity_card[sec.key].filter((e) => e.status === 'suspected').length
  }
  return count
})

function suspectedItemKey(section: SuspectedSection, value: string): string {
  return `${section}::${value}`
}

function isEntryActionLoading(section: SuspectedSection, value: string, action: 'keep' | 'delete'): boolean {
  if (!props.resolvingSuspected) return false
  if (props.resolvingSuspectedTarget) {
    return (
      props.resolvingSuspectedTarget.section === section &&
      props.resolvingSuspectedTarget.value === value &&
      props.resolvingSuspectedTarget.action === action
    )
  }
  return (
    pendingSuspectedAction.value?.key === suspectedItemKey(section, value) &&
    pendingSuspectedAction.value?.action === action
  )
}

function requestKeepSuspected(section: SuspectedSection, value: string): void {
  if (props.resolvingSuspected) return
  confirmingDeleteKey.value = null
  pendingSuspectedAction.value = { key: suspectedItemKey(section, value), action: 'keep' }
  emit('resolve-suspected', { section, value, action: 'keep' })
}

function openDeleteConfirmSuspected(section: SuspectedSection, value: string): void {
  if (props.resolvingSuspected) return
  confirmingDeleteKey.value = suspectedItemKey(section, value)
}

function confirmDeleteSuspected(section: SuspectedSection, value: string): void {
  if (props.resolvingSuspected) return
  pendingSuspectedAction.value = { key: suspectedItemKey(section, value), action: 'delete' }
  emit('resolve-suspected', { section, value, action: 'delete' })
}

watch(
  () => props.resolvingSuspected,
  (next, prev) => {
    if (!next) {
      pendingSuspectedAction.value = null
      if (prev && !props.suspectedError) {
        confirmingDeleteKey.value = null
      }
    }
  },
)

function syncFromProps(): void {
  showHistoricalRecords.value = false
  confirmingDeleteKey.value = null
  pendingSuspectedAction.value = null
  if (props.mode === 'create') {
    formAge.value = 20
    formStartPeriod.value = 'morning'
    formStartingLocationChoice.value = ''
    formCustomStartingLocation.value = ''
    Object.assign(formStartTime, {
      ...DEFAULT_STAR_TIME,
      hour: 8,
      minute: 0,
    })
    formVisibility.race = raceChoices.value[0]?.label || '人類'
    formVisibility.gender = '未指定'
    formVisibility.body_type = '一般體型'
    formVisibility.appearance_template = 'ordinary'
    formVisibility.appearance_notes = '一般長相'
    formVisibility.visible_equipment = []
    customRaceMode.value = false
    advancedOpen.value = false
    advancedDescription.value = ''
    advancedValidationError.value = null
    dirtyFlags.race = false
    dirtyFlags.gender = false
    dirtyFlags.body_type = false
    dirtyFlags.appearance_template = false
    emit('reset-preview')
  }
}

function selectPresetRace(label: string): void {
  customRaceMode.value = false
  formVisibility.race = label
  dirtyFlags.race = true
  advancedValidationError.value = null
  if (props.previewResult) {
    emit('reset-preview')
  }
}

async function selectCustomRaceMode(): Promise<void> {
  customRaceMode.value = true
  advancedOpen.value = true
  dirtyFlags.race = false
  advancedValidationError.value = null
  if (props.previewResult) {
    emit('reset-preview')
  }
  await nextTick()
  advancedTextareaRef.value?.focus()
}

function toggleAdvancedPanel(): void {
  advancedOpen.value = !advancedOpen.value
  advancedValidationError.value = null
}

function handleAdvancedInput(): void {
  if (advancedValidationError.value && advancedDescription.value.trim() !== '') {
    advancedValidationError.value = null
  }
  if (props.previewResult) {
    emit('reset-preview')
  }
}

function requestPreview(): void {
  const desc = advancedDescription.value.trim()
  if (!desc) {
    advancedOpen.value = true
    advancedValidationError.value = tm.value.advancedDescRequiredError
    void nextTick(() => advancedTextareaRef.value?.focus())
    return
  }
  advancedValidationError.value = null
  emit('preview', {
    world_id: 'world_medieval',
    description: desc,
    locale: locale.value,
    custom_race_requested: customRaceMode.value,
    explicit_overrides: {
      ...(dirtyFlags.race && !customRaceMode.value ? { race: formVisibility.race } : {}),
      ...(dirtyFlags.gender ? { gender: formVisibility.gender } : {}),
      ...(dirtyFlags.body_type ? { body_type: formVisibility.body_type } : {}),
      ...(dirtyFlags.appearance_template ? { appearance_template: formVisibility.appearance_template } : {}),
      ...(formVisibility.visible_equipment.length > 0 ? { visible_equipment: [...formVisibility.visible_equipment] } : {}),
    },
  })
}

function formatCopperSummary(totalCopper: number): string {
  const safe = Math.max(0, Math.floor(totalCopper))
  const gold = Math.floor(safe / 10000)
  const silver = Math.floor((safe % 10000) / 100)
  const copper = safe % 100
  const parts: string[] = []
  if (gold > 0) parts.push(`${gold} ${locale.value === 'en' ? 'Gold' : '金'}`)
  if (silver > 0) parts.push(`${silver} ${locale.value === 'en' ? 'Silver' : '銀'}`)
  if (copper > 0 || parts.length === 0) parts.push(`${copper} ${locale.value === 'en' ? 'Copper' : '銅'}`)
  return parts.join(' ')
}

function toggleEquipment(item: string): void {
  const idx = formVisibility.visible_equipment.indexOf(item)
  if (idx >= 0) {
    formVisibility.visible_equipment.splice(idx, 1)
  } else if (formVisibility.visible_equipment.length < 5) {
    formVisibility.visible_equipment.push(item)
  }
}

function handleTemplateChange(): void {
  dirtyFlags.appearance_template = true
  const found = APPEARANCE_TEMPLATES.find((t) => t.key === formVisibility.appearance_template)
  formVisibility.appearance_notes = found?.notes ?? '一般長相'
}

function handleSubmit(): void {
  if (props.mode !== 'create') {
    emit('close')
    return
  }
  const periodOpt = getCreationTimePeriodOption(formStartPeriod.value)
  const normalized = normalizeStarTime({
    year: formStartTime.year,
    month: formStartTime.month,
    day: formStartTime.day,
    hour: periodOpt.hour,
    minute: periodOpt.minute,
  })
  const safeAge = Math.max(1, Math.floor(Number(formAge.value) || 1))
  const startingLocation = resolvedStartingLocationInput()

  if (props.previewResult?.preview_token) {
    emit('create', {
      age: safeAge,
      time_period: formStartPeriod.value,
      starting_star_time: normalized,
      ...(startingLocation ? { starting_location: startingLocation } : {}),
      preview_token: props.previewResult.preview_token,
    })
    return
  }

  if (customRaceMode.value || (advancedOpen.value && advancedDescription.value.trim() !== '')) {
    requestPreview()
    return
  }

  const tpl = APPEARANCE_TEMPLATES.find((t) => t.key === formVisibility.appearance_template)

  emit('create', {
    age: safeAge,
    time_period: formStartPeriod.value,
    starting_star_time: normalized,
    ...(startingLocation ? { starting_location: startingLocation } : {}),
    visibility_profile: {
      race: formVisibility.race,
      gender: formVisibility.gender || '未指定',
      body_type: formVisibility.body_type || '一般體型',
      appearance_template: formVisibility.appearance_template || 'ordinary',
      appearance_notes: tpl?.notes ?? '一般長相',
      visible_equipment: formVisibility.visible_equipment.map((eq) => ({
        value: eq,
        status: 'confirmed',
        recorded_at: null,
        recorded_star_time: normalized,
        note: '創角初始行裝',
      })),
    },
  })
}

function formatEntryTime(entry: CardEntry): string {
  if (entry.recorded_star_time) {
    return formatStarTimeShort(entry.recorded_star_time, locale.value)
  }
  if (!entry.recorded_at) return ''
  const d = new Date(entry.recorded_at)
  if (Number.isNaN(d.getTime())) return entry.recorded_at
  return d.toLocaleString(locale.value, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

function entryTooltip(entry: CardEntry): string {
  const parts: string[] = []
  if (entry.status === 'suspected') parts.push(tm.value.tooltipSuspected)
  if (entry.status === 'historical') parts.push(tm.value.tooltipHistorical)
  const t = formatEntryTime(entry)
  if (t) parts.push(`${tm.value.tooltipRecordedTime}${t}`)
  if (entry.note) parts.push(`${tm.value.tooltipContext}${entry.note}`)
  return parts.join(' ｜ ')
}

function formatEntryValue(section: string, value: string): string {
  if (section === 'origins') return translateOrigin(value, locale.value)
  return value
}

function requestClose(): void {
  emit('close')
}

function handleDialogClose(): void {
  if (dialogRef.value) {
    dialogRef.value.returnValue = ''
  }
  if (props.open) {
    emit('close')
  }
}

function isOutsideDialog(event: PointerEvent, dialog: HTMLDialogElement): boolean {
  const rect = dialog.getBoundingClientRect()
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
}

function onPointerDown(event: PointerEvent): void {
  if (!dialogRef.value || 'closedBy' in HTMLDialogElement.prototype) return
  pressedOutside = isOutsideDialog(event, dialogRef.value)
}

function onPointerUp(event: PointerEvent): void {
  if (!dialogRef.value || 'closedBy' in HTMLDialogElement.prototype) return
  if (pressedOutside && isOutsideDialog(event, dialogRef.value)) {
    dialogRef.value.close()
  }
  pressedOutside = false
}

watch(
  () => [props.open, props.mode, props.character?.id],
  ([isOpen]) => {
    const dialog = dialogRef.value
    if (!dialog) return
    if (isOpen) {
      syncFromProps()
      if (!dialog.open) {
        dialog.showModal()
      }
    } else if (dialog.open) {
      dialog.close()
    }
  },
)

onMounted(() => {
  if (props.open && dialogRef.value && !dialogRef.value.open) {
    dialogRef.value.showModal()
  }
})

onBeforeUnmount(() => {
  if (dialogRef.value?.open) {
    dialogRef.value.close()
  }
})
</script>

<template>
  <dialog
    ref="dialogRef"
    closedby="any"
    aria-labelledby="character-dialog-title"
    class="card-dialog"
    @close="handleDialogClose"
    @pointerdown="onPointerDown"
    @pointerup="onPointerUp"
  >
    <!-- CREATE MODE: Whitelisted First-Impression Appearance + Mandatory Star Time & Unlimited Age -->
    <form v-if="mode === 'create'" class="dialog-form" @submit.prevent="handleSubmit">
      <header class="dialog-head">
        <div>
          <h1 id="character-dialog-title" class="dialog-title">{{ tm.createTitle }}</h1>
          <p class="dialog-subtitle">{{ tm.createSubtitle }}</p>
        </div>
        <button type="button" class="btn-close-icon" :aria-label="tm.closeAria" @click="requestClose">✕</button>
      </header>

      <div class="dialog-body">
        <div class="locked-name-banner">
          <span>{{ tm.lockedNameBanner }}</span>
        </div>

        <!-- Mandatory Starting Star Time & Unlimited Age -->
        <fieldset class="card-fieldset is-timeline">
          <legend>{{ tm.timelineLegend }}</legend>

          <div class="timeline-grid">
            <div class="field-group">
              <label for="start-year">{{ tm.startYearLabel }}</label>
              <input id="start-year" v-model.number="formStartTime.year" type="number" min="1" max="999999" required class="field-input" />
            </div>
            <div class="field-group">
              <label for="start-month">{{ tm.startMonthLabel }}</label>
              <input id="start-month" v-model.number="formStartTime.month" type="number" min="1" max="12" required class="field-input" />
            </div>
            <div class="field-group">
              <label for="start-day">{{ tm.startDayLabel }}</label>
              <input id="start-day" v-model.number="formStartTime.day" type="number" min="1" max="30" required class="field-input" />
            </div>
            <div class="field-group">
              <label for="start-period">{{ tm.startPeriodLabel }}</label>
              <select id="start-period" v-model="formStartPeriod" class="field-input">
                <option v-for="p in CREATION_TIME_PERIODS" :key="p.key" :value="p.key">
                  {{ translateCreationPeriod(p.key, locale) }}
                </option>
              </select>
            </div>
            <div class="field-group">
              <label for="char-age">{{ tm.ageLabel }}</label>
              <input id="char-age" v-model.number="formAge" type="number" min="1" required class="field-input" />
            </div>
          </div>

          <div class="timeline-preview">
            <span>{{ tm.startMomentPrefix }}<strong>{{ previewStartBanner }}</strong> ({{ translateCreationPeriod(selectedPeriodOption.key, locale) }} · {{ translateSeason(getSeason(formStartTime.month), locale) }})</span>
            <span>{{ tm.birthStarPrefix }}<strong>{{ formatStarYear(previewBirthYear, locale) }}</strong>{{ tm.birthStarHiddenNote }}</span>
          </div>

          <div class="starting-location-block">
            <div class="field-group">
              <label for="char-starting-location">{{ tm.startingLocationLabel }}</label>
              <select
                id="char-starting-location"
                v-model="formStartingLocationChoice"
                class="field-input"
              >
                <option value="">{{ tm.startingLocationDefaultOption }}</option>
                <option
                  v-for="loc in presetLocationChoices"
                  :key="loc.id"
                  :value="loc.name"
                >
                  {{ formatLocationChoiceLabel(loc) }}
                </option>
                <option :value="CUSTOM_LOCATION_SENTINEL">{{ tm.startingLocationCustomOption }}</option>
              </select>
            </div>
            <div v-if="formStartingLocationChoice === CUSTOM_LOCATION_SENTINEL" class="field-group">
              <input
                id="char-starting-location-custom"
                v-model="formCustomStartingLocation"
                type="text"
                maxlength="120"
                class="field-input"
                :placeholder="tm.startingLocationCustomPlaceholder"
              />
            </div>
            <p class="field-hint">{{ tm.startingLocationHint }}</p>
          </div>
        </fieldset>

        <!-- Whitelisted First-Impression Appearance -->
        <fieldset class="card-fieldset is-public">
          <legend>{{ tm.publicLegend }}</legend>

          <div class="field-group">
            <span id="char-race-label" class="field-label-text">{{ tm.raceLabel }}</span>
            <div class="race-grid" role="radiogroup" aria-labelledby="char-race-label">
              <button
                v-for="race in raceChoices"
                :key="race.key"
                type="button"
                role="radio"
                class="race-chip"
                :class="{ selected: !customRaceMode && formVisibility.race === race.label }"
                :aria-checked="!customRaceMode && formVisibility.race === race.label"
                @click="selectPresetRace(race.label)"
              >
                {{ translateRaceInfo(race.label, locale, worldRaces).name }}
              </button>
              <button
                type="button"
                role="radio"
                class="race-chip is-custom-race"
                :class="{ selected: customRaceMode }"
                :aria-checked="customRaceMode"
                @click="selectCustomRaceMode"
              >
                ✦ {{ tm.customRaceBtn }}
              </button>
            </div>
            <div class="race-info-card" aria-live="polite">
              <template v-if="customRaceMode">
                <div class="race-info-head">
                  <strong class="race-info-name">{{ tm.customRaceTitle }}</strong>
                </div>
                <p class="race-info-row">{{ tm.customRaceDesc }}</p>
              </template>
              <template v-else>
                <div class="race-info-head">
                  <strong class="race-info-name">{{ selectedRaceProfile.name }}</strong>
                  <span class="race-info-tag">{{ selectedRaceProfile.tagline }}</span>
                </div>
                <p class="race-info-row">
                  <span class="race-info-label">{{ tm.visibleTraitsLabel }}</span>
                  <span>{{ selectedRaceProfile.visibleTraits }}</span>
                </p>
                <p class="race-info-row">
                  <span class="race-info-label">{{ tm.loreHintLabel }}</span>
                  <span>{{ selectedRaceProfile.loreHint }}</span>
                </p>
              </template>
            </div>
          </div>

          <div class="three-col">
            <div class="field-group">
              <label for="char-appearance-tpl">{{ tm.appearanceStyleLabel }}</label>
              <select
                id="char-appearance-tpl"
                v-model="formVisibility.appearance_template"
                class="field-input"
                @change="handleTemplateChange"
              >
                <option v-for="tpl in APPEARANCE_TEMPLATES" :key="tpl.key" :value="tpl.key">
                  {{ translateAppearanceLabel(tpl.key, locale) }}
                </option>
              </select>
              <span class="field-hint">{{ translateAppearanceNotes(selectedAppearanceTemplate.key, locale) }}</span>
            </div>

            <div class="field-group">
              <label for="char-gender">{{ tm.genderLabel }}</label>
              <select
                id="char-gender"
                v-model="formVisibility.gender"
                class="field-input"
                @change="dirtyFlags.gender = true"
              >
                <option v-for="g in GENDER_WHITELIST" :key="g" :value="g">{{ translateGender(g, locale) }}</option>
              </select>
            </div>

            <div class="field-group">
              <label for="char-body-type">{{ tm.bodyTypeLabel }}</label>
              <select
                id="char-body-type"
                v-model="formVisibility.body_type"
                class="field-input"
                @change="dirtyFlags.body_type = true"
              >
                <option v-for="b in BODY_TYPE_WHITELIST" :key="b" :value="b">{{ translateBodyType(b, locale) }}</option>
              </select>
            </div>
          </div>

          <div class="field-group">
            <span class="field-label-text">{{ tm.equipmentLabel }}</span>
            <div class="equip-grid">
              <button
                v-for="eq in VISIBLE_EQUIPMENT_WHITELIST"
                :key="eq"
                type="button"
                class="equip-chip"
                :class="{ selected: formVisibility.visible_equipment.includes(eq) }"
                @click="toggleEquipment(eq)"
              >
                {{ formVisibility.visible_equipment.includes(eq) ? '✓ ' : '+ ' }}{{ translateEquipment(eq, locale) }}
              </button>
            </div>
          </div>
        </fieldset>

        <!-- Expandable Advanced Natural-Language Creation -->
        <section class="card-fieldset is-advanced">
          <button
            type="button"
            class="advanced-toggle-btn"
            :aria-expanded="advancedOpen"
            aria-controls="advanced-creation-panel"
            @click="toggleAdvancedPanel"
          >
            <span class="advanced-toggle-head">
              <strong>{{ advancedOpen ? '▾ ' : '▸ ' }}{{ tm.advancedToggleTitle }}</strong>
              <span class="advanced-toggle-sub">{{ tm.advancedToggleHint }}</span>
            </span>
          </button>

          <div v-if="advancedOpen" id="advanced-creation-panel" class="advanced-panel">
            <div class="field-group">
              <label for="advanced-description">
                {{ tm.advancedDescLabel }}
                <span v-if="customRaceMode" aria-hidden="true">*</span>
              </label>
              <textarea
                id="advanced-description"
                ref="advancedTextareaRef"
                v-model="advancedDescription"
                rows="4"
                maxlength="2000"
                class="field-input advanced-textarea"
                :required="customRaceMode"
                :placeholder="tm.advancedDescPlaceholder"
                :aria-invalid="advancedValidationError || previewError ? 'true' : 'false'"
                :aria-describedby="advancedValidationError || previewError ? 'advanced-desc-error advanced-desc-helper' : 'advanced-desc-helper'"
                @input="handleAdvancedInput"
              />
              <span id="advanced-desc-helper" class="field-hint">
                {{ customRaceMode ? tm.customRaceRequiredHint : tm.advancedDescHelper }}
              </span>
              <p
                v-if="advancedValidationError || previewError"
                id="advanced-desc-error"
                class="advanced-error"
                role="alert"
                aria-live="polite"
              >
                {{ advancedValidationError || previewError }}
              </p>
            </div>

            <div v-if="!previewResult" class="advanced-actions">
              <button
                type="button"
                class="btn-preview"
                :disabled="previewing"
                @click="requestPreview"
              >
                {{ previewing ? tm.previewingBtn : tm.previewBtn }}
              </button>
            </div>

            <!-- Immersive Traveler Journal Preview Card -->
            <div v-else class="preview-journal-card" aria-live="polite">
              <div class="preview-journal-head">
                <div>
                  <h2 class="preview-journal-title">{{ tm.previewCardTitle }}</h2>
                  <p class="preview-journal-sub">{{ tm.previewCardSubtitle }}</p>
                </div>
                <button type="button" class="btn-reedit" @click="emit('reset-preview')">
                  {{ tm.reeditBtn }}
                </button>
              </div>

              <div class="preview-journal-grid">
                <div class="preview-kv">
                  <span class="meta-label">{{ translateCardField('names', locale) }}</span>
                  <strong>{{ previewResult.display_traveler_name }}</strong>
                  <span v-if="previewResult.character_name" class="field-hint">{{ tm.previewNameHiddenNote }}</span>
                </div>
                <div class="preview-kv">
                  <span class="meta-label">{{ tm.raceTitle }}</span>
                  <strong>
                    {{ translateRaceInfo(previewResult.race, locale, worldRaces).name }}
                    <span v-if="previewResult.is_new_world_race" class="new-race-badge">{{ tm.previewNewRaceBadge }}</span>
                  </strong>
                </div>
                <div class="preview-kv">
                  <span class="meta-label">{{ tm.genderTitle }} / {{ tm.bodyTypeTitle }}</span>
                  <strong>{{ translateGender(previewResult.gender, locale) }} · {{ translateBodyType(previewResult.body_type, locale) }}</strong>
                </div>
                <div v-if="translateStatureImpression(previewResult.narrative_attributes, locale)" class="preview-kv">
                  <span class="meta-label">{{ translateStatureHeading(locale) }}</span>
                  <strong>{{ translateStatureImpression(previewResult.narrative_attributes, locale) }}</strong>
                </div>
                <div
                  v-if="translateAttributeTiers(previewResult.narrative_attributes, locale).length"
                  class="preview-kv"
                >
                  <span class="meta-label">{{ translateAttributeHeading(locale) }}</span>
                  <div class="mini-tags">
                    <span
                      v-for="tier in translateAttributeTiers(previewResult.narrative_attributes, locale)"
                      :key="`pv-attr-${tier.key}`"
                      class="mini-tag is-impression"
                    >
                      {{ tier.label }} · {{ tier.tierLabel }}
                    </span>
                  </div>
                </div>
                <div class="preview-kv">
                  <span class="meta-label">{{ tm.previewOriginLabel }}</span>
                  <strong>{{ translateOrigin(previewResult.origin_label, locale) }}</strong>
                </div>
              </div>

              <div class="field-group">
                <span class="meta-label">{{ tm.appearanceTitle }}</span>
                <p class="readonly-text">{{ previewResult.appearance_notes }}</p>
              </div>

              <div v-if="previewResult.equipped_items.length || previewResult.carried_items.length" class="field-group">
                <span class="meta-label">{{ tm.equipmentTitle }}</span>
                <div class="preview-tags">
                  <span v-for="(item, idx) in previewResult.equipped_items" :key="`eq-${idx}`" class="preview-tag">
                    {{ item.name }}
                  </span>
                  <span v-for="(item, idx) in previewResult.carried_items" :key="`ca-${idx}`" class="preview-tag is-carried">
                    {{ item.name }}
                  </span>
                </div>
                <p v-if="previewResult.downgraded_notices.length" class="field-hint">
                  {{ tm.previewEquipmentAdjustedNote }}
                </p>
              </div>

              <div class="field-group">
                <span class="meta-label">{{ tm.previewWealthLabel }}</span>
                <p class="readonly-text">
                  {{ formatCopperSummary(previewResult.wallet_copper) }}
                  <template v-if="previewResult.gold_bars > 0">
                    · {{ previewResult.gold_bars }} {{ tm.previewGoldBarsSuffix }}
                  </template>
                  <template v-if="previewResult.wealth_notes.length">
                    · {{ previewResult.wealth_notes.join('、') }}
                  </template>
                </p>
              </div>

              <div v-if="previewResult.traits.length" class="field-group">
                <span class="meta-label">{{ tm.secSkillsLabel }} / {{ tm.secPassivesLabel }}</span>
                <div class="preview-tags">
                  <span v-for="(tr, idx) in previewResult.traits" :key="`tr-${idx}`" class="preview-tag is-secret">
                    {{ tr.value }}
                  </span>
                </div>
                <span class="field-hint">{{ tm.previewHiddenTraitsNote }}</span>
              </div>
            </div>
          </div>
        </section>
      </div>

      <footer class="dialog-foot">
        <button type="button" class="btn-cancel" @click="requestClose">{{ tm.cancelBtn }}</button>
        <button type="submit" class="btn-save" :disabled="saving">
          {{ saving ? tm.creatingSubmitBtn : tm.createSubmitBtn }}
        </button>
      </footer>
    </form>

    <!-- VIEW MODE: 100% Read-Only Character Sheet & Append-Only Story/Star Calendar Timeline -->
    <div v-else class="dialog-form">
      <header class="dialog-head">
        <div>
          <h1 id="character-dialog-title" class="dialog-title">
            {{ tm.viewTitle }}
          </h1>
          <p class="dialog-subtitle">
            {{ tm.viewSubtitle }}
          </p>
        </div>
        <button type="button" class="btn-close-icon" :aria-label="tm.closeAria" @click="requestClose">✕</button>
      </header>

      <div v-if="character" class="dialog-body">
        <div class="readonly-banner">
          <span>{{ tm.readonlyBanner }}</span>
        </div>

        <div v-if="totalSuspectedCount > 0" class="suspected-pending-banner" role="status">
          <span>{{ tm.suspectedPendingBanner.replace('{n}', String(totalSuspectedCount)) }}</span>
        </div>

        <p v-if="suspectedError" class="suspected-error-banner" role="alert">
          {{ suspectedError }}
        </p>

        <div v-if="hasPastRecords" class="past-records-toggle-row">
          <button
            type="button"
            class="btn-past-records-toggle"
            :aria-expanded="showHistoricalRecords"
            @click="showHistoricalRecords = !showHistoricalRecords"
          >
            {{
              showHistoricalRecords
                ? tm.hidePastRecordsBtn
                : tm.showPastRecordsBtn.replace('{n}', String(historicalEntriesCount))
            }}
          </button>
        </div>

        <!-- Star Calendar Timeline Meta -->
        <section class="card-fieldset is-timeline">
          <div class="ro-title-row">
            <strong class="ro-name">{{ translateCharacterName(character.name, locale) }}</strong>
            <span class="ro-lock-badge">{{ tm.readonlyBadge }}</span>
          </div>
          <div class="ro-meta-grid">
            <div class="ro-stat">
              <span class="ro-stat-label">{{ tm.currentStarTimeLabel }}</span>
              <strong>{{ formatStarTimeShort(character.current_star_time, locale) }}</strong>
            </div>
            <div class="ro-stat">
              <span class="ro-stat-label">{{ tm.startStarTimeLabel }}</span>
              <strong>{{ formatStarTimeShort(character.starting_star_time, locale) }}</strong>
            </div>
            <div class="ro-stat">
              <span class="ro-stat-label">{{ tm.ageAndBirthLabel }}</span>
              <strong>{{ sm.yearsOld.replace('{age}', String(character.age ?? 20)) }} ({{ formatStarYear(character.birth_star_year ?? 1080, locale) }} {{ tm.bornSuffix }})</strong>
            </div>
            <div v-if="character.starting_location" class="ro-stat">
              <span class="ro-stat-label">{{ tm.startingLocationLabel }}</span>
              <strong>{{ translateLocationDisplay(character.starting_location, locale) }}</strong>
            </div>
          </div>
        </section>

        <!-- Public Visibility Profile -->
        <section class="card-fieldset is-public">
          <h2 class="section-legend is-public">{{ tm.publicSectionTitle }}</h2>

          <div class="meta-grid">
            <div class="meta-box" :title="viewRaceProfile.visibleTraits">
              <span class="meta-label">{{ tm.raceTitle }}</span>
              <strong>{{ viewRaceProfile.name }}</strong>
              <span class="meta-sub">{{ viewRaceProfile.tagline }}</span>
            </div>
            <div class="meta-box">
              <span class="meta-label">{{ tm.genderTitle }}</span>
              <strong>{{ translateGender(character.visibility_profile.gender, locale) }}</strong>
            </div>
            <div class="meta-box">
              <span class="meta-label">{{ tm.bodyTypeTitle }}</span>
              <strong>{{ translateBodyType(character.visibility_profile.body_type, locale) }}</strong>
            </div>
          </div>

          <div class="field-group">
            <span class="meta-label">{{ tm.appearanceTitle }}</span>
            <p class="readonly-text">{{ viewAppearanceText }}</p>
            <div
              v-if="translateNarrativeImpressions(character.narrative_impressions, locale).length"
              class="impression-strip"
              :aria-label="translateImpressionHeading(locale)"
            >
              <span class="meta-label">{{ translateImpressionHeading(locale) }}</span>
              <div class="mini-tags">
                <span
                  v-for="(note, idx) in translateNarrativeImpressions(character.narrative_impressions, locale)"
                  :key="`ro-imp-${idx}`"
                  class="mini-tag is-impression"
                >
                  {{ note }}
                </span>
              </div>
            </div>
            <div
              v-if="translateStatureImpression(character.narrative_attributes, locale)"
              class="impression-strip stature-strip"
              :aria-label="translateStatureHeading(locale)"
            >
              <span class="meta-label">{{ translateStatureHeading(locale) }}</span>
              <p class="readonly-text">{{ translateStatureImpression(character.narrative_attributes, locale) }}</p>
            </div>
            <div
              v-if="translateMutableAppearanceSummary(character.narrative_attributes?.mutable_appearance, locale).length"
              class="impression-strip mutable-appearance-strip"
              :aria-label="translateMutableAppearanceHeading(locale)"
            >
              <span class="meta-label">{{ translateMutableAppearanceHeading(locale) }}</span>
              <div class="mini-tags">
                <span
                  v-for="(item, idx) in translateMutableAppearanceSummary(character.narrative_attributes?.mutable_appearance, locale)"
                  :key="`ro-mut-${idx}`"
                  class="mini-tag"
                >
                  {{ item }}
                </span>
              </div>
            </div>
            <div
              v-if="translateAttributeTiers(character.narrative_attributes, locale).length"
              class="impression-strip attribute-tier-strip"
              :aria-label="translateAttributeHeading(locale)"
            >
              <span class="meta-label">{{ translateAttributeHeading(locale) }}</span>
              <div class="mini-tags">
                <span
                  v-for="tier in translateAttributeTiers(character.narrative_attributes, locale)"
                  :key="`ro-attr-${tier.key}`"
                  class="mini-tag is-impression"
                >
                  {{ tier.label }} · {{ tier.tierLabel }}
                </span>
                <span
                  v-for="(lbl, idx) in character.narrative_attributes?.external_bonus_labels ?? []"
                  :key="`ro-boon-${idx}`"
                  class="mini-tag is-public"
                >
                  {{ lbl }}
                </span>
              </div>
            </div>
          </div>

          <div class="field-group">
            <span class="meta-label">{{ tm.equipmentTitle }}</span>
            <ul v-if="displayedVisibleEquipment.length" class="timeline-list">
              <li
                v-for="(entry, idx) in displayedVisibleEquipment"
                :key="`${entry.value}-${idx}`"
                class="timeline-item is-public"
                :class="[
                  `status-${entry.status}`,
                  { 'is-confirming-delete': confirmingDeleteKey === suspectedItemKey('visible_equipment', entry.value) },
                ]"
                :title="entryTooltip(entry)"
              >
                <div class="entry-main">
                  <div class="entry-label-wrap">
                    <span class="entry-val">{{ translateEquipment(entry.value, locale) }}</span>
                    <span v-if="entry.status === 'suspected'" class="status-pill is-suspected">{{ sm.suspectedBadge }}</span>
                    <span v-else-if="entry.status === 'historical'" class="status-pill is-historical">{{ sm.historicalBadge }}</span>
                  </div>
                  <div
                    v-if="entry.status === 'suspected'"
                    class="suspected-entry-actions"
                    :aria-busy="resolvingSuspected ? 'true' : undefined"
                  >
                    <template v-if="confirmingDeleteKey === suspectedItemKey('visible_equipment', entry.value)">
                      <span class="suspected-confirm-prompt">{{ tm.suspectedDeleteConfirmPrompt }}</span>
                      <button
                        type="button"
                        class="btn-suspected-confirm-delete"
                        :class="{ 'is-loading': isEntryActionLoading('visible_equipment', entry.value, 'delete') }"
                        :disabled="resolvingSuspected"
                        @click="confirmDeleteSuspected('visible_equipment', entry.value)"
                      >
                        <span
                          v-if="isEntryActionLoading('visible_equipment', entry.value, 'delete')"
                          class="suspected-spinner"
                          aria-hidden="true"
                        />
                        {{ isEntryActionLoading('visible_equipment', entry.value, 'delete') ? tm.suspectedDeletingBtn : tm.suspectedConfirmDeleteBtn }}
                      </button>
                      <button
                        type="button"
                        class="btn-suspected-cancel"
                        :disabled="resolvingSuspected"
                        @click="confirmingDeleteKey = null"
                      >
                        {{ tm.suspectedCancelBtn }}
                      </button>
                    </template>
                    <template v-else>
                      <button
                        type="button"
                        class="btn-suspected-keep"
                        :class="{ 'is-loading': isEntryActionLoading('visible_equipment', entry.value, 'keep') }"
                        :disabled="resolvingSuspected"
                        @click="requestKeepSuspected('visible_equipment', entry.value)"
                      >
                        <span
                          v-if="isEntryActionLoading('visible_equipment', entry.value, 'keep')"
                          class="suspected-spinner"
                          aria-hidden="true"
                        />
                        {{ isEntryActionLoading('visible_equipment', entry.value, 'keep') ? tm.suspectedKeepingBtn : tm.suspectedKeepBtn }}
                      </button>
                      <button
                        type="button"
                        class="btn-suspected-delete"
                        :disabled="resolvingSuspected"
                        @click="openDeleteConfirmSuspected('visible_equipment', entry.value)"
                      >
                        {{ tm.suspectedDeleteBtn }}
                      </button>
                    </template>
                  </div>
                </div>
                <div v-if="formatEntryTime(entry) || entry.note" class="entry-sub">
                  <time v-if="formatEntryTime(entry)">{{ formatEntryTime(entry) }}</time>
                  <span v-if="entry.note">{{ entry.note }}</span>
                </div>
              </li>
            </ul>
            <p v-else class="empty-hint">{{ tm.noEquipmentHint }}</p>
          </div>
        </section>

        <!-- Read-Only Coin Purse & Satchel (Pure-Text Economy, Zero Action Buttons) -->
        <section class="card-fieldset is-economy">
          <h2 class="section-legend">{{ tm.economySectionTitle }}</h2>

          <div class="field-group">
            <span class="meta-label">{{ tm.walletLabel }}</span>
            <ul v-if="character.wallets?.length" class="wallet-list">
              <li v-for="w in character.wallets" :key="w.id || w.currency_id" class="wallet-pill">
                <span class="wallet-currency">{{ w.currency_translations?.[locale] || w.currency_name }}</span>
                <strong class="wallet-amount">{{ formatWalletBalance(w, locale) }}</strong>
              </li>
            </ul>
            <p v-else class="empty-hint">{{ tm.emptyWalletHint }}</p>
          </div>

          <div class="field-group">
            <span class="meta-label">{{ tm.inventoryLabel }}</span>
            <ul v-if="character.inventories?.length" class="timeline-list">
              <li
                v-for="item in character.inventories"
                :key="item.id"
                class="timeline-item"
              >
                <div class="entry-main">
                  <span class="entry-val">{{ resolveInventoryItemName(item, locale) }}<template v-if="item.quantity > 1"> ×{{ item.quantity }}</template></span>
                  <span class="status-pill">{{ resolveInventoryStatusLabel(item.item_status, locale) }}</span>
                </div>
                <div v-if="item.acquired_star_time" class="entry-sub">
                  <time>{{ formatStarTimeShort(item.acquired_star_time, locale) }}</time>
                </div>
              </li>
            </ul>
            <p v-else class="empty-hint">{{ tm.emptyInventoryHint }}</p>
          </div>
        </section>

        <!-- Private 5-Category Identity Card + Names -->
        <section class="card-fieldset is-private">
          <h2 class="section-legend">{{ tm.privateSectionTitle }}</h2>

          <div v-for="sec in CARD_SECTIONS" :key="sec.key" class="field-group">
            <span class="meta-label">{{ sec.label }}</span>
            <ul v-if="displayedSectionEntries(sec.key).length" class="timeline-list">
              <li
                v-for="(entry, idx) in displayedSectionEntries(sec.key)"
                :key="`${entry.value}-${idx}`"
                class="timeline-item"
                :class="[
                  `status-${entry.status}`,
                  { 'is-confirming-delete': confirmingDeleteKey === suspectedItemKey(sec.key, entry.value) },
                ]"
                :title="entryTooltip(entry)"
              >
                <div class="entry-main">
                  <div class="entry-label-wrap">
                    <span class="entry-val">{{ formatEntryValue(sec.key, entry.value) }}</span>
                    <span v-if="entry.status === 'suspected'" class="status-pill is-suspected">{{ sm.suspectedBadge }}</span>
                    <span v-else-if="entry.status === 'historical'" class="status-pill is-historical">{{ sm.historicalBadge }}</span>
                  </div>
                  <div
                    v-if="entry.status === 'suspected' || entry.status === 'confirmed'"
                    class="suspected-entry-actions"
                    :aria-busy="resolvingSuspected ? 'true' : undefined"
                  >
                    <template v-if="confirmingDeleteKey === suspectedItemKey(sec.key, entry.value)">
                      <span class="suspected-confirm-prompt">{{ tm.suspectedDeleteConfirmPrompt }}</span>
                      <button
                        type="button"
                        class="btn-suspected-confirm-delete"
                        :class="{ 'is-loading': isEntryActionLoading(sec.key, entry.value, 'delete') }"
                        :disabled="resolvingSuspected"
                        @click="confirmDeleteSuspected(sec.key, entry.value)"
                      >
                        <span
                          v-if="isEntryActionLoading(sec.key, entry.value, 'delete')"
                          class="suspected-spinner"
                          aria-hidden="true"
                        />
                        {{ isEntryActionLoading(sec.key, entry.value, 'delete') ? tm.suspectedDeletingBtn : tm.suspectedConfirmDeleteBtn }}
                      </button>
                      <button
                        type="button"
                        class="btn-suspected-cancel"
                        :disabled="resolvingSuspected"
                        @click="confirmingDeleteKey = null"
                      >
                        {{ tm.suspectedCancelBtn }}
                      </button>
                    </template>
                    <template v-else>
                      <button
                        v-if="entry.status === 'suspected'"
                        type="button"
                        class="btn-suspected-keep"
                        :class="{ 'is-loading': isEntryActionLoading(sec.key, entry.value, 'keep') }"
                        :disabled="resolvingSuspected"
                        @click="requestKeepSuspected(sec.key, entry.value)"
                      >
                        <span
                          v-if="isEntryActionLoading(sec.key, entry.value, 'keep')"
                          class="suspected-spinner"
                          aria-hidden="true"
                        />
                        {{ isEntryActionLoading(sec.key, entry.value, 'keep') ? tm.suspectedKeepingBtn : tm.suspectedKeepBtn }}
                      </button>
                      <button
                        type="button"
                        class="btn-suspected-delete"
                        :disabled="resolvingSuspected"
                        @click="openDeleteConfirmSuspected(sec.key, entry.value)"
                      >
                        {{ tm.suspectedDeleteBtn }}
                      </button>
                    </template>
                  </div>
                </div>
                <div v-if="formatEntryTime(entry) || entry.note" class="entry-sub">
                  <time v-if="formatEntryTime(entry)">{{ formatEntryTime(entry) }}</time>
                  <span v-if="entry.note">{{ entry.note }}</span>
                </div>
              </li>
            </ul>
            <p v-else class="empty-hint">{{ sec.emptyText }}</p>
          </div>

          <div class="field-group">
            <span class="meta-label">{{ tm.backstoryLabel }}</span>
            <p class="readonly-text">{{ character.identity_card.backstory || tm.backstoryEmpty }}</p>
          </div>

          <div v-if="showHistoricalRecords && character.card_history?.length" class="ro-history-box">
            <span class="ro-group-label">{{ tm.historyLedgerLabel }}</span>
            <ul class="ro-history-list">
              <li
                v-for="entry in character.card_history"
                :key="entry.id"
                class="ro-history-item"
                :class="{ 'is-suspected': entry.suspected }"
              >
                <time class="ro-hist-time">{{ formatStarTimeShort(entry.star_time, locale) }}</time>
                <span class="ro-hist-field">{{ translateCardField(entry.field, locale) }}</span>
                <span class="ro-hist-val">{{ formatEntryValue(entry.field, entry.value) }}</span>
                <span v-if="entry.suspected" class="suspected-badge">{{ tm.suspectedUnconfirmed }}</span>
              </li>
            </ul>
          </div>
        </section>
      </div>

      <footer class="dialog-foot">
        <button type="button" class="btn-save" @click="requestClose">{{ tm.closeViewBtn }}</button>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
.card-dialog {
  width: min(94vw, 48rem);
  max-height: min(90dvh, 54rem);
  margin: auto;
  padding: 0;
  border-radius: 1.1rem;
  border: 1px solid var(--border-gold-strong);
  background: linear-gradient(170deg, rgba(24, 19, 32, 0.98) 0%, rgba(12, 10, 17, 0.99) 100%);
  color: var(--text-parchment);
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.78);
}

.card-dialog:modal {
  overscroll-behavior: contain;
}

.card-dialog::backdrop {
  background: rgba(5, 4, 9, 0.72);
  backdrop-filter: blur(5px);
}

.dialog-form {
  display: flex;
  flex-direction: column;
  max-height: min(90dvh, 54rem);
}

.dialog-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  padding: 1.1rem 1.35rem;
  border-bottom: 1px solid rgba(214, 168, 86, 0.24);
}

.dialog-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 1.15rem;
  color: var(--accent-gold);
}

.dialog-subtitle {
  margin: 0.25rem 0 0;
  font-size: 0.8rem;
  color: var(--text-muted);
  line-height: 1.4;
}

.btn-close-icon {
  min-width: 2.25rem;
  min-height: 2.25rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-muted);
  cursor: pointer;
}

.dialog-body {
  flex: 1;
  overflow-y: auto;
  padding: 1.1rem 1.35rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.locked-name-banner {
  padding: 0.65rem 0.9rem;
  border-radius: 0.7rem;
  border: 1px solid rgba(214, 168, 86, 0.35);
  background: rgba(214, 168, 86, 0.08);
  font-size: 0.83rem;
}

.readonly-banner {
  padding: 0.55rem 0.8rem;
  border-radius: 0.6rem;
  border: 1px dashed rgba(214, 168, 86, 0.35);
  background: rgba(214, 168, 86, 0.08);
  font-size: 0.76rem;
  color: #ebd9b4;
}

.card-fieldset {
  padding: 0.95rem 1rem;
  border-radius: 0.85rem;
  border: 1px solid rgba(214, 168, 86, 0.26);
  background: rgba(255, 255, 255, 0.025);
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.card-fieldset.is-public {
  border-color: rgba(76, 201, 240, 0.34);
  background: rgba(76, 201, 240, 0.04);
}

.card-fieldset.is-timeline {
  border-color: rgba(214, 168, 86, 0.44);
  background: rgba(214, 168, 86, 0.05);
}

.card-fieldset.is-economy {
  border-color: rgba(214, 168, 86, 0.36);
  background: rgba(214, 168, 86, 0.04);
}

.wallet-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.wallet-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.38rem 0.72rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(214, 168, 86, 0.35);
  background: rgba(14, 11, 20, 0.72);
  font-size: 0.82rem;
}

.wallet-currency {
  color: var(--text-muted);
  font-size: 0.76rem;
}

.wallet-amount {
  color: var(--accent-gold);
}

.card-fieldset legend {
  padding: 0 0.45rem;
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--accent-gold);
}

.section-legend {
  margin: 0;
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--accent-gold);
}

.section-legend.is-public {
  color: var(--accent-arcane);
}

.timeline-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(7.2rem, 1fr));
  gap: 0.6rem;
}

.timeline-preview {
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
  padding: 0.6rem 0.75rem;
  border-radius: 0.6rem;
  background: rgba(12, 10, 18, 0.7);
  border: 1px dashed rgba(214, 168, 86, 0.35);
  font-size: 0.8rem;
  color: var(--text-parchment);
}

.starting-location-block {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  margin-top: 0.25rem;
}

.starting-location-block .field-hint {
  margin: 0;
  font-size: 0.75rem;
  color: var(--text-muted);
}

.two-col,
.meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  gap: 0.65rem;
}

.three-col {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10.5rem, 1fr));
  gap: 0.65rem;
}

.field-hint {
  font-size: 0.74rem;
  color: var(--text-muted);
  line-height: 1.35;
}

.race-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.race-chip {
  padding: 0.38rem 0.85rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.34);
  background: rgba(214, 168, 86, 0.06);
  color: var(--text-parchment);
  font-size: 0.82rem;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease, transform 0.1s ease;
}

.race-chip:hover {
  border-color: rgba(214, 168, 86, 0.65);
  background: rgba(214, 168, 86, 0.14);
}

.race-chip.selected {
  border-color: var(--accent-gold);
  background: rgba(214, 168, 86, 0.24);
  color: #fff6df;
  font-weight: 700;
}

.race-info-card {
  padding: 0.7rem 0.85rem;
  border-radius: 0.65rem;
  border: 1px solid rgba(76, 201, 240, 0.32);
  background: rgba(12, 14, 24, 0.72);
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.race-info-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}

.race-info-name {
  font-size: 0.92rem;
  color: var(--accent-arcane);
}

.race-info-tag {
  font-size: 0.73rem;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  border: 1px solid rgba(76, 201, 240, 0.3);
  background: rgba(76, 201, 240, 0.1);
  color: #bfe9f7;
}

.race-info-row {
  margin: 0;
  font-size: 0.79rem;
  line-height: 1.48;
  color: var(--text-parchment);
  display: flex;
  align-items: baseline;
  gap: 0.45rem;
}

.race-info-label {
  flex-shrink: 0;
  font-size: 0.71rem;
  font-weight: 600;
  padding: 0.08rem 0.4rem;
  border-radius: 0.3rem;
  background: rgba(255, 255, 255, 0.08);
  color: #d6d3e0;
}

.meta-sub {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.meta-box {
  padding: 0.5rem 0.7rem;
  border-radius: 0.55rem;
  background: rgba(10, 8, 14, 0.65);
  border: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.meta-box strong {
  font-size: 0.88rem;
  color: var(--text-parchment);
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.field-group label,
.field-label-text {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--text-parchment);
}

.field-input {
  width: 100%;
  padding: 0.5rem 0.7rem;
  min-height: 2.4rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(214, 168, 86, 0.3);
  background: rgba(10, 8, 14, 0.92);
  color: var(--text-parchment);
  font-size: 0.88rem;
}

.field-input:user-invalid {
  border-color: #ef6f6c;
}

.equip-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.equip-chip {
  padding: 0.32rem 0.7rem;
  border-radius: 999px;
  border: 1px solid rgba(76, 201, 240, 0.35);
  background: rgba(76, 201, 240, 0.06);
  color: #bde8f7;
  font-size: 0.78rem;
  cursor: pointer;
}

.equip-chip.selected {
  border-color: var(--accent-arcane);
  background: rgba(76, 201, 240, 0.22);
  color: #ffffff;
  font-weight: 600;
}

.ro-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.ro-name {
  font-size: 1.15rem;
  font-family: var(--font-serif);
  color: var(--accent-gold);
}

.ro-lock-badge {
  font-size: 0.74rem;
  padding: 0.22rem 0.6rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.38);
  background: rgba(214, 168, 86, 0.12);
  color: var(--accent-gold);
}

.ro-meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: 0.65rem;
}

.ro-stat {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.55rem 0.7rem;
  border-radius: 0.6rem;
  background: rgba(12, 10, 18, 0.6);
  font-size: 0.82rem;
}

.ro-stat-label {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.ro-group-label {
  font-size: 0.76rem;
  color: var(--text-muted);
  font-weight: 600;
}

.meta-label {
  font-size: 0.76rem;
  font-weight: 600;
  color: var(--text-muted);
}

.readonly-text {
  margin: 0;
  font-size: 0.85rem;
  color: var(--text-parchment);
  line-height: 1.5;
}

.empty-hint {
  margin: 0;
  font-size: 0.76rem;
  color: var(--text-muted);
  font-style: italic;
}

.timeline-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.timeline-item {
  padding: 0.45rem 0.7rem;
  border-radius: 0.55rem;
  background: rgba(214, 168, 86, 0.1);
  border: 1px solid rgba(214, 168, 86, 0.32);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.timeline-item.is-public {
  background: rgba(76, 201, 240, 0.1);
  border-color: rgba(76, 201, 240, 0.34);
}

.timeline-item.status-suspected {
  background: rgba(130, 134, 148, 0.14);
  border: 1px dashed rgba(168, 174, 190, 0.48);
  color: #b4b9c7;
}

.timeline-item.status-historical {
  background: rgba(255, 255, 255, 0.03);
  border-color: rgba(255, 255, 255, 0.12);
  color: #8c8899;
}

.timeline-item.status-historical .entry-val {
  text-decoration: line-through;
}

.entry-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.entry-label-wrap {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-wrap: wrap;
}

.suspected-pending-banner {
  padding: 0.55rem 0.8rem;
  border-radius: 0.6rem;
  border: 1px dashed rgba(214, 168, 86, 0.42);
  background: rgba(214, 168, 86, 0.08);
  font-size: 0.78rem;
  color: #f3dfb8;
}

.suspected-error-banner {
  margin: 0;
  padding: 0.5rem 0.75rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(248, 113, 113, 0.48);
  background: rgba(127, 29, 29, 0.28);
  font-size: 0.78rem;
  color: #fecaca;
}

.timeline-item.is-confirming-delete {
  border-color: rgba(239, 68, 68, 0.65);
  background: rgba(127, 29, 29, 0.24);
}

.suspected-entry-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.suspected-confirm-prompt {
  font-size: 0.72rem;
  color: #fca5a5;
  margin-right: 0.15rem;
}

.btn-suspected-keep,
.btn-suspected-delete,
.btn-suspected-confirm-delete,
.btn-suspected-cancel {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  padding: 0.22rem 0.55rem;
  border-radius: 0.42rem;
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.15s ease, background 0.15s ease;
}

.btn-suspected-keep {
  border: 1px solid rgba(52, 211, 153, 0.48);
  background: rgba(16, 185, 129, 0.16);
  color: #a7f3d0;
}

.btn-suspected-delete {
  border: 1px solid rgba(248, 113, 113, 0.45);
  background: rgba(239, 68, 68, 0.14);
  color: #fecaca;
}

.btn-suspected-confirm-delete {
  border: 1px solid rgba(248, 113, 113, 0.85);
  background: rgba(220, 38, 38, 0.85);
  color: #ffffff;
}

.btn-suspected-cancel {
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(255, 255, 255, 0.06);
  color: #e2e8f0;
}

.btn-suspected-keep:disabled,
.btn-suspected-delete:disabled,
.btn-suspected-confirm-delete:disabled,
.btn-suspected-cancel:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.btn-suspected-keep.is-loading:disabled,
.btn-suspected-confirm-delete.is-loading:disabled {
  opacity: 0.85;
  cursor: wait;
}

.suspected-spinner {
  width: 0.72rem;
  height: 0.72rem;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  display: inline-block;
  flex-shrink: 0;
  animation: suspected-spin 0.7s linear infinite;
}

@keyframes suspected-spin {
  to {
    transform: rotate(360deg);
  }
}

.entry-val {
  font-size: 0.85rem;
  font-weight: 600;
}

.status-pill {
  padding: 0.06rem 0.42rem;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 600;
}

.status-pill.is-suspected {
  background: rgba(156, 163, 175, 0.22);
  border: 1px solid rgba(156, 163, 175, 0.45);
  color: #d1d5db;
}

.status-pill.is-historical {
  background: rgba(255, 255, 255, 0.08);
  color: #a1a1aa;
}

.entry-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.72rem;
  color: var(--text-muted);
}

.ro-history-item.is-suspected {
  filter: grayscale(100%);
  opacity: 0.68;
  border-style: dashed;
  background: rgba(160, 160, 160, 0.14);
  border-color: rgba(180, 180, 180, 0.45);
  color: #c8c8c8;
}

.suspected-badge {
  font-style: normal;
  font-size: 0.68rem;
  padding: 0.06rem 0.35rem;
  border-radius: 0.3rem;
  background: rgba(255, 255, 255, 0.14);
  color: #e0e0e0;
}

.ro-history-box {
  margin-top: 0.35rem;
  padding-top: 0.65rem;
  border-top: 1px dashed rgba(214, 168, 86, 0.25);
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.past-records-toggle-row {
  display: flex;
  justify-content: flex-end;
}

.btn-past-records-toggle {
  padding: 0.35rem 0.78rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.4);
  background: rgba(214, 168, 86, 0.1);
  color: var(--accent-gold);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.btn-past-records-toggle:hover {
  background: rgba(214, 168, 86, 0.2);
  border-color: rgba(214, 168, 86, 0.68);
}

.ro-history-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.ro-history-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  padding: 0.4rem 0.6rem;
  border-radius: 0.5rem;
  background: rgba(12, 10, 18, 0.6);
  border: 1px solid rgba(214, 168, 86, 0.18);
  font-size: 0.78rem;
}

.ro-hist-time {
  color: var(--accent-gold);
  font-variant-numeric: tabular-nums;
}

.ro-hist-field {
  padding: 0.05rem 0.38rem;
  border-radius: 0.3rem;
  background: rgba(214, 168, 86, 0.15);
  font-size: 0.72rem;
}

.dialog-foot {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
  padding: 0.95rem 1.35rem;
  border-top: 1px solid rgba(214, 168, 86, 0.24);
  background: rgba(14, 11, 20, 0.92);
}

.btn-cancel {
  padding: 0.55rem 1.1rem;
  border-radius: 0.6rem;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: transparent;
  color: var(--text-parchment);
  cursor: pointer;
}

.btn-save {
  padding: 0.55rem 1.25rem;
  border-radius: 0.6rem;
  border: 1px solid var(--border-gold-strong);
  background: linear-gradient(135deg, #c9923b, #9c6622);
  color: #16100a;
  font-weight: 700;
  cursor: pointer;
}

.race-chip.is-custom-race {
  border-style: dashed;
}

.is-advanced {
  padding: 0.85rem 1rem;
  border-radius: 0.75rem;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: rgba(20, 16, 28, 0.72);
}

.advanced-toggle-btn {
  width: 100%;
  text-align: left;
  background: transparent;
  border: 0;
  color: var(--text-parchment);
  cursor: pointer;
  padding: 0.25rem 0;
  font: inherit;
}

.advanced-toggle-head {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.advanced-toggle-sub {
  font-size: 0.8rem;
  color: var(--text-muted);
}

.advanced-panel {
  margin-top: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.advanced-textarea {
  font: inherit;
  font-size: max(1rem, 1em);
  min-height: 5.5rem;
  resize: vertical;
  width: 100%;
  box-sizing: border-box;
}

.advanced-textarea[aria-invalid='true'] {
  border-color: #f87171;
}

.advanced-error {
  margin: 0.25rem 0 0;
  font-size: 0.84rem;
  color: #fca5a5;
}

.advanced-actions {
  display: flex;
  justify-content: flex-end;
}

.btn-preview,
.btn-reedit {
  padding: 0.5rem 1rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(214, 168, 86, 0.5);
  background: rgba(214, 168, 86, 0.14);
  color: var(--text-parchment);
  cursor: pointer;
  font-weight: 600;
}

.preview-journal-card {
  padding: 0.9rem 1rem;
  border-radius: 0.7rem;
  border: 1px solid rgba(214, 168, 86, 0.45);
  background: rgba(14, 11, 20, 0.86);
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

.preview-journal-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
}

.preview-journal-title {
  margin: 0;
  font-size: 1rem;
  color: var(--accent-gold);
}

.preview-journal-sub {
  margin: 0.2rem 0 0;
  font-size: 0.8rem;
  color: var(--text-muted);
}

.preview-journal-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.6rem;
}

.preview-kv {
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
  padding: 0.45rem 0.6rem;
  border-radius: 0.5rem;
  background: rgba(255, 255, 255, 0.04);
}

.new-race-badge {
  display: inline-block;
  margin-left: 0.35rem;
  padding: 0.05rem 0.4rem;
  border-radius: 999px;
  font-size: 0.7rem;
  background: rgba(214, 168, 86, 0.22);
  color: var(--accent-gold);
}

.preview-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.preview-tag {
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  font-size: 0.8rem;
  background: rgba(214, 168, 86, 0.16);
  border: 1px solid rgba(214, 168, 86, 0.35);
}

.preview-tag.is-carried {
  background: rgba(148, 163, 184, 0.16);
  border-color: rgba(148, 163, 184, 0.35);
}

.preview-tag.is-secret {
  background: rgba(167, 139, 250, 0.16);
  border-color: rgba(167, 139, 250, 0.35);
}
</style>
