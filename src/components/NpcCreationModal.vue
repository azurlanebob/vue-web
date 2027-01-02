<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { getCreationMessages } from '@/i18n/creationMessages'
import {
  normalizeBodyTypeKey,
  normalizeGenderKey,
  normalizeSupportedLocale,
  translateBodyType,
  translateGender,
  translateRaceInfo,
} from '@/i18n/gameTerms'
import type { SupportedLocale } from '@/i18n/locales'
import {
  RACE_PROFILES,
  normalizeRoomNpc,
  type ExistingNPCOption,
  type NPCCreationAction,
  type NPCCreationPreviewResult,
  type NpcProfile,
  type PendingNPCCreationDraft,
  type RawRoomNpc,
} from '@/types/rpg'

const NPC_GENDER_OPTIONS = ['未指定', '女', '男', '中性', '其他'] as const
const NPC_BODY_TYPE_OPTIONS = [
  '一般體型',
  '纖細',
  '精實',
  '魁梧',
  '高大',
  '勻稱',
  '高大結實',
  '嬌小靈巧',
  '壯碩',
  '修長',
] as const

function normalizeDraftGender(raw: string | undefined | null): string {
  switch (normalizeGenderKey(raw)) {
    case '女性':
      return '女'
    case '男性':
      return '男'
    case '中性':
      return '中性'
    case '其他':
      return '其他'
    default:
      return '未指定'
  }
}

function normalizeDraftBodyType(raw: string | undefined | null): string {
  const norm = normalizeBodyTypeKey(raw)
  return (NPC_BODY_TYPE_OPTIONS as readonly string[]).includes(norm) ? norm : '一般體型'
}

function normalizeDraftSizeTier(raw: string | undefined | null): string {
  const k = (raw || '').trim().toLowerCase()
  if (k === 'gargantuan') return 'colossal'
  if (['tiny', 'small', 'medium', 'large', 'huge', 'colossal'].includes(k)) return k
  return 'medium'
}

const props = withDefaults(
  defineProps<{
    open: boolean
    mode?: 'manual' | 'prompt'
    draft?: PendingNPCCreationDraft | null
    stepIndex?: number
    totalSteps?: number
    nextSceneName?: string
    worldRaces?: Array<{
      key?: string
      label?: string
      name?: string
      entity_kind?: string
      translations?: Record<string, string>
      public_description?: string
    }>
    existingNpcs?: ExistingNPCOption[]
    worldId: string
    roomId: string
    characterId: string
    starTimestamp?: number
    locale: SupportedLocale | string
    apiBaseUrl: string
    token?: string | null
    busy?: boolean
  }>(),
  {
    mode: 'manual',
    draft: null,
    stepIndex: 1,
    totalSteps: 1,
    nextSceneName: '',
    worldRaces: () => [],
    existingNpcs: () => [],
    starTimestamp: 0,
    token: null,
    busy: false,
  },
)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'submit-prompt', action: NPCCreationAction): void
  (e: 'created', npc: NpcProfile): void
}>()

const resolvedLocale = computed(() => normalizeSupportedLocale(props.locale))
const m = computed(() => getCreationMessages(resolvedLocale.value))
const normalizedWorldRaces = computed(() =>
  (props.worldRaces ?? []).map((r) => ({
    key: r.key || r.label || r.name || '',
    label: r.label || r.name || r.key || '',
    translations: r.translations,
    public_description: r.public_description,
  })),
)
const dialogRef = ref<HTMLDialogElement | null>(null)
const firstInputRef = ref<HTMLElement | null>(null)
const existingFilterInputRef = ref<HTMLInputElement | null>(null)
const existingSelectRef = ref<HTMLSelectElement | null>(null)

const showHelp = ref(false)
const actionMode = ref<'create' | 'bind_existing'>('create')
const entityKind = ref<'sentient' | 'creature'>('sentient')
const race = ref('人類')
const gender = ref('未指定')
const bodyType = ref('一般體型')
const sizeTier = ref('medium')
const trueName = ref('')
const knownByPlayer = ref(false)
const knownTouchedByUser = ref(false)
const mobility = ref<'transient' | 'anchored' | 'companion'>('transient')
const acquaintance = ref('stranger')
const description = ref('')
const joinFocus = ref(true)
const existingNpcId = ref('')
const existingFilter = ref('')

const previewing = ref(false)
const submitting = ref(false)
const errorMessage = ref('')
const previewBanner = ref<NPCCreationPreviewResult | null>(null)

const availableRaces = computed(() => {
  const fromProp = props.worldRaces?.length
    ? props.worldRaces.map((r) => ({ name: r.name || r.label || r.key || '人類', entity_kind: r.entity_kind || 'sentient' }))
    : RACE_PROFILES.map((r) => ({ name: r.name, entity_kind: 'sentient' }))
  const list = [...fromProp]
  if (entityKind.value === 'creature') {
    for (const c of ['犬類', '馬匹', '野獸', '飛禽', '巨龍']) {
      if (!list.some((r) => r.name === c)) {
        list.push({ name: c, entity_kind: 'creature' })
      }
    }
  }
  if (race.value && !list.some((r) => r.name === race.value)) {
    list.unshift({ name: race.value, entity_kind: entityKind.value })
  }
  return list
})

const mergedExistingNpcs = computed<ExistingNPCOption[]>(() => {
  if (props.draft?.existing_npcs?.length) return props.draft.existing_npcs
  return props.existingNpcs ?? []
})

const filteredExistingNpcs = computed<ExistingNPCOption[]>(() => {
  const q = existingFilter.value.trim().toLowerCase()
  if (!q) return mergedExistingNpcs.value
  return mergedExistingNpcs.value.filter((npc) => {
    const raceLabel = translateRaceInfo(npc.race || '人類', resolvedLocale.value, normalizedWorldRaces.value).name
    const haystack = [
      npc.display_name || '',
      npc.name,
      npc.race || '',
      raceLabel,
      npc.location || '',
      npc.appearance_summary || '',
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
})

function formatExistingNpcAppearanceSnippet(raw: string | undefined): string {
  const clean = (raw || '').replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  return clean.length > 24 ? `${clean.slice(0, 24)}…` : clean
}

watch(filteredExistingNpcs, (list) => {
  if (!list.some((npc) => npc.id === existingNpcId.value)) {
    existingNpcId.value = list[0]?.id || ''
  }
})

watch(actionMode, async (modeVal) => {
  if (modeVal === 'bind_existing' && props.open) {
    await nextTick()
    existingFilterInputRef.value?.focus()
  }
})

function resetFromProps(): void {
  errorMessage.value = ''
  previewBanner.value = null
  showHelp.value = false
  actionMode.value = 'create'
  knownTouchedByUser.value = false
  existingFilter.value = ''

  if (props.draft) {
    entityKind.value = props.draft.entity_kind === 'creature' ? 'creature' : 'sentient'
    race.value = props.draft.race || '人類'
    gender.value = normalizeDraftGender(props.draft.gender)
    bodyType.value = normalizeDraftBodyType(props.draft.body_type)
    sizeTier.value = normalizeDraftSizeTier(props.draft.size_tier)
    trueName.value = props.draft.name || ''
    acquaintance.value = props.draft.initial_acquaintance_status || 'stranger'
    knownByPlayer.value = Boolean(props.draft.known_by_player)
    mobility.value =
      props.draft.mobility === 'anchored' || props.draft.mobility === 'companion' ? props.draft.mobility : 'transient'
    description.value = props.draft.description || ''
    joinFocus.value = props.draft.join_focus ?? true
  } else {
    entityKind.value = 'sentient'
    race.value = props.worldRaces?.[0]?.name || props.worldRaces?.[0]?.label || '人類'
    gender.value = '未指定'
    bodyType.value = '一般體型'
    sizeTier.value = 'medium'
    trueName.value = ''
    acquaintance.value = 'stranger'
    knownByPlayer.value = false
    mobility.value = 'transient'
    description.value = ''
    joinFocus.value = true
  }
  existingNpcId.value = mergedExistingNpcs.value[0]?.id || ''
}

watch(
  () => [props.open, props.draft?.draft_id] as const,
  async ([isOpen]) => {
    const dlg = dialogRef.value
    if (isOpen) {
      resetFromProps()
      await nextTick()
      if (dlg && !dlg.open) {
        dlg.showModal?.()
      }
      firstInputRef.value?.focus()
    } else if (dlg && dlg.open) {
      dlg.close?.()
    }
  },
  { immediate: true },
)

function handleAcquaintanceChange(nextVal: string): void {
  acquaintance.value = nextVal
  if (!knownTouchedByUser.value) {
    knownByPlayer.value = nextVal !== 'stranger'
  }
}

function handleKnownCheckboxChange(): void {
  knownTouchedByUser.value = true
}

function resolveErrorText(code: string | undefined, fallbackMsg: string): string {
  if (code === 'OUT_OF_WORLD_CONCEPT') return m.value.errOutOfWorld
  if (code === 'DUPLICATE_NPC_TRUE_NAME') return m.value.errDuplicateTrueName
  if (code === 'CREATION_FORBIDDEN') return m.value.errForbidden
  return fallbackMsg || m.value.errRequestFailed
}

async function handlePreview(): Promise<void> {
  if (actionMode.value !== 'create' || previewing.value) return
  previewing.value = true
  errorMessage.value = ''
  previewBanner.value = null
  try {
    const res = await fetch(`${props.apiBaseUrl}/v1/worlds/${encodeURIComponent(props.worldId || 'world-default')}/npcs/preview`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(props.token ? { Authorization: `Bearer ${props.token}` } : {}),
      },
      body: JSON.stringify({
        room_id: props.roomId,
        character_id: props.characterId,
        entity_kind: entityKind.value,
        race: race.value,
        gender: gender.value,
        body_type: bodyType.value,
        size_tier: sizeTier.value,
        name: trueName.value.trim(),
        known_by_player: knownByPlayer.value,
        description: description.value.trim(),
        locale: props.locale,
      }),
    })
    const json = await res.json().catch(() => ({}))
    const data = json?.data as NPCCreationPreviewResult | undefined
    if (data && !data.valid) {
      errorMessage.value = resolveErrorText(data.reason_code, data.message || '')
    } else if (data) {
      previewBanner.value = data
      if (!race.value && data.race) race.value = data.race
      if (gender.value === '未指定' && data.gender) gender.value = data.gender
    }
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : m.value.errRequestFailed
  } finally {
    previewing.value = false
  }
}

async function handleSubmit(): Promise<void> {
  if (submitting.value || props.busy) return
  errorMessage.value = ''

  if (actionMode.value === 'bind_existing') {
    if (!existingNpcId.value) return
    if (props.mode === 'prompt') {
      emit('submit-prompt', {
        draft_id: props.draft?.draft_id,
        action: 'bind_existing',
        existing_npc_id: existingNpcId.value,
        alias_to_add: props.draft?.appearance_callout || props.draft?.name || '',
      })
    } else {
      emit('close')
    }
    return
  }

  if (props.mode === 'prompt') {
    emit('submit-prompt', {
      draft_id: props.draft?.draft_id,
      action: 'create',
      entity_kind: entityKind.value,
      race: race.value,
      gender: gender.value,
      body_type: bodyType.value,
      size_tier: sizeTier.value,
      name: trueName.value.trim(),
      known_by_player: knownByPlayer.value,
      mobility: mobility.value,
      initial_acquaintance_status: acquaintance.value,
      description: description.value.trim(),
      join_focus: joinFocus.value,
    })
    return
  }

  submitting.value = true
  try {
    const res = await fetch(`${props.apiBaseUrl}/v1/worlds/${encodeURIComponent(props.worldId || 'world-default')}/npcs`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(props.token ? { Authorization: `Bearer ${props.token}` } : {}),
      },
      body: JSON.stringify({
        room_id: props.roomId,
        character_id: props.characterId,
        entity_kind: entityKind.value,
        race: race.value,
        gender: gender.value,
        body_type: bodyType.value,
        size_tier: sizeTier.value,
        name: trueName.value.trim(),
        known_by_player: knownByPlayer.value,
        mobility: mobility.value,
        initial_acquaintance_status: acquaintance.value,
        description: description.value.trim(),
        join_focus: joinFocus.value,
        locale: props.locale,
        star_timestamp: props.starTimestamp || 0,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      errorMessage.value = resolveErrorText(json?.code, json?.message)
      return
    }
    if (json?.data) {
      emit('created', normalizeRoomNpc(json.data as RawRoomNpc))
    }
    emit('close')
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : m.value.errRequestFailed
  } finally {
    submitting.value = false
  }
}

function handleCancel(): void {
  if (props.mode === 'prompt') {
    emit('submit-prompt', {
      draft_id: props.draft?.draft_id,
      action: 'cancel',
    })
    return
  }
  emit('close')
}

function handleKeydown(e: KeyboardEvent): void {
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
    e.preventDefault()
    void handleSubmit()
  }
}
</script>

<template>
  <dialog
    ref="dialogRef"
    class="creation-dialog"
    aria-labelledby="npc-creation-title"
    @cancel.prevent="handleCancel"
    @keydown="handleKeydown"
  >
    <div v-if="open" class="creation-sheet">
      <header class="creation-header">
        <div class="header-title-wrap">
          <div v-if="totalSteps > 1" class="step-pill">
            <span>{{ m.stepBadgeTemplate.replace('{step}', String(stepIndex)).replace('{total}', String(totalSteps)) }}</span>
            <span v-if="nextSceneName" class="step-next">
              · {{ m.stepNextScenePrefix.replace('{name}', nextSceneName) }}
            </span>
          </div>
          <h2 id="npc-creation-title">
            {{ mode === 'prompt' ? m.npcModalTitlePrompt : m.npcModalTitleManual }}
          </h2>
        </div>
        <div class="header-actions">
          <button
            type="button"
            class="help-circle-btn"
            :aria-label="m.modalHelpAria"
            :aria-expanded="showHelp"
            @click="showHelp = !showHelp"
          >
            ?
          </button>
          <button type="button" class="close-x-btn" :aria-label="m.closeBtn" @click="handleCancel">✕</button>
        </div>
      </header>

      <div v-if="showHelp" class="inline-help-box" role="region">
        <p>{{ m.toolbarHelpNpcBody }}</p>
        <p class="kb-hint">{{ m.keyboardHint }}</p>
      </div>

      <div v-if="mode === 'prompt' && draft?.source_quote" class="dialogue-draft-banner">
        <div class="banner-title">{{ m.dialogueDraftHint }}</div>
        <blockquote>「{{ draft.source_quote }}」</blockquote>
      </div>

      <form class="creation-form" @submit.prevent="handleSubmit">
        <div v-if="mode === 'prompt' && mergedExistingNpcs.length > 0" class="mode-radio-row" role="radiogroup">
          <label class="radio-card" :class="{ active: actionMode === 'create' }">
            <input ref="firstInputRef" v-model="actionMode" type="radio" name="npc-action-mode" value="create" />
            <span>{{ m.npcModeCreate }}</span>
          </label>
          <label class="radio-card" :class="{ active: actionMode === 'bind_existing' }">
            <input v-model="actionMode" type="radio" name="npc-action-mode" value="bind_existing" />
            <span>{{ m.npcModeBindExisting }}</span>
          </label>
        </div>

        <template v-if="actionMode === 'bind_existing'">
          <div class="field-group">
            <div class="filter-label-row">
              <label for="bind-existing-npc">{{ m.npcExistingSelectLabel }}</label>
              <span class="filter-count-pill">{{ filteredExistingNpcs.length }} / {{ mergedExistingNpcs.length }}</span>
            </div>
            <input
              id="bind-existing-npc-filter"
              ref="existingFilterInputRef"
              v-model="existingFilter"
              type="search"
              class="field-input filter-input"
              :placeholder="m.npcExistingFilterPlaceholder"
              :aria-label="m.npcExistingFilterPlaceholder"
              @keydown.down.prevent="existingSelectRef?.focus()"
            />
            <select
              id="bind-existing-npc"
              ref="existingSelectRef"
              v-model="existingNpcId"
              class="field-input"
              :disabled="filteredExistingNpcs.length === 0"
            >
              <option v-if="filteredExistingNpcs.length === 0" value="" disabled>
                {{ m.npcExistingFilterNoMatch }}
              </option>
              <option v-for="npc in filteredExistingNpcs" :key="npc.id" :value="npc.id">
                {{ npc.display_name || npc.name }}（{{ translateRaceInfo(npc.race || '人類', resolvedLocale, normalizedWorldRaces).name }}）{{ npc.location ? `— ${npc.location}` : '' }}{{ formatExistingNpcAppearanceSnippet(npc.appearance_summary) ? ` · ${formatExistingNpcAppearanceSnippet(npc.appearance_summary)}` : '' }}
              </option>
            </select>
            <span class="field-hint">{{ m.npcExistingAliasHint }}</span>
          </div>
        </template>

        <template v-else>
          <div class="field-grid-2">
            <div class="field-group">
              <span class="field-label-text">{{ m.npcEntityKindLabel }}</span>
              <div class="inline-radios" role="radiogroup">
                <label class="inline-radio-pill" :class="{ active: entityKind === 'sentient' }">
                  <input
                    :ref="mode === 'manual' || mergedExistingNpcs.length === 0 ? 'firstInputRef' : undefined"
                    v-model="entityKind"
                    type="radio"
                    name="npc-entity-kind"
                    value="sentient"
                  />
                  <span>{{ m.npcEntitySentient }}</span>
                </label>
                <label class="inline-radio-pill" :class="{ active: entityKind === 'creature' }">
                  <input v-model="entityKind" type="radio" name="npc-entity-kind" value="creature" />
                  <span>{{ m.npcEntityCreature }}</span>
                </label>
              </div>
            </div>

            <div class="field-group">
              <label for="npc-race">{{ m.npcRaceLabel }}</label>
              <select id="npc-race" v-model="race" class="field-input">
                <option v-for="r in availableRaces" :key="r.name" :value="r.name">
                  {{ translateRaceInfo(r.name, resolvedLocale, normalizedWorldRaces).name }}
                </option>
              </select>
              <span class="field-hint">{{ m.npcRaceImmutableHint }}</span>
            </div>
          </div>

          <div class="field-grid-3">
            <div class="field-group">
              <label for="npc-gender">{{ m.npcGenderLabel }}</label>
              <select id="npc-gender" v-model="gender" class="field-input">
                <option v-for="g in NPC_GENDER_OPTIONS" :key="g" :value="g">
                  {{ translateGender(g, resolvedLocale) }}
                </option>
              </select>
              <span class="field-hint">{{ m.npcGenderImmutableHint }}</span>
            </div>

            <div class="field-group">
              <label for="npc-body-type">{{ m.npcBodyTypeLabel }}</label>
              <select id="npc-body-type" v-model="bodyType" class="field-input">
                <option v-for="b in NPC_BODY_TYPE_OPTIONS" :key="b" :value="b">
                  {{ translateBodyType(b, resolvedLocale) }}
                </option>
              </select>
            </div>

            <div class="field-group">
              <label for="npc-size-tier">{{ m.npcSizeTierLabel }}</label>
              <select id="npc-size-tier" v-model="sizeTier" class="field-input">
                <option value="tiny">{{ m.npcSizeTiny }}</option>
                <option value="small">{{ m.npcSizeSmall }}</option>
                <option value="medium">{{ m.npcSizeMedium }}</option>
                <option value="large">{{ m.npcSizeLarge }}</option>
                <option value="huge">{{ m.npcSizeHuge }}</option>
                <option value="colossal">{{ m.npcSizeColossal }}</option>
              </select>
            </div>
          </div>

          <div class="field-grid-2">
            <div class="field-group">
              <label for="npc-true-name">{{ m.npcTrueNameLabel }}</label>
              <input
                id="npc-true-name"
                v-model="trueName"
                type="text"
                maxlength="60"
                class="field-input"
                :placeholder="m.npcTrueNamePlaceholder"
              />
            </div>

            <div class="field-group">
              <label for="npc-acquaintance">{{ m.npcAcquaintanceLabel }}</label>
              <select
                id="npc-acquaintance"
                :value="acquaintance"
                class="field-input"
                @change="handleAcquaintanceChange(($event.target as HTMLSelectElement).value)"
              >
                <option value="stranger">{{ m.npcAcqStranger }}</option>
                <option value="acquainted">{{ m.npcAcqAcquainted }}</option>
                <option value="friendly">{{ m.npcAcqFriendly }}</option>
                <option value="close">{{ m.npcAcqClose }}</option>
                <option value="hostile">{{ m.npcAcqHostile }}</option>
              </select>
            </div>
          </div>

          <div class="checkbox-row">
            <label class="checkbox-label">
              <input v-model="knownByPlayer" type="checkbox" @change="handleKnownCheckboxChange" />
              <span>
                <strong>{{ m.npcKnownByPlayerLabel }}</strong>
                <small>{{ m.npcKnownByPlayerHint }}</small>
              </span>
            </label>
          </div>

          <div class="field-grid-2">
            <div class="field-group">
              <label for="npc-mobility">{{ m.npcMobilityLabel }}</label>
              <select id="npc-mobility" v-model="mobility" class="field-input">
                <option value="transient">{{ m.npcMobilityTransient }}</option>
                <option value="anchored">{{ m.npcMobilityAnchored }}</option>
                <option value="companion">{{ m.npcMobilityCompanion }}</option>
              </select>
            </div>

            <div class="field-group checkbox-align">
              <label class="checkbox-label compact">
                <input v-model="joinFocus" type="checkbox" />
                <span>{{ m.npcJoinFocusLabel }}</span>
              </label>
            </div>
          </div>

          <div class="field-group">
            <label for="npc-desc">{{ m.npcDescLabel }}</label>
            <textarea
              id="npc-desc"
              v-model="description"
              rows="3"
              maxlength="1200"
              class="field-input"
              :placeholder="m.npcDescPlaceholder"
            />
          </div>

          <div v-if="previewBanner" class="preview-summary-card">
            <strong>{{ previewBanner.appearance_callout }}</strong>
            <span>
              {{ translateRaceInfo(previewBanner.race, resolvedLocale, normalizedWorldRaces).name }} ·
              {{ translateGender(previewBanner.gender, resolvedLocale) }} ·
              {{ translateBodyType(previewBanner.body_type, resolvedLocale) }}
            </span>
          </div>
        </template>

        <p v-if="errorMessage" class="error-banner" role="alert">{{ errorMessage }}</p>

        <footer class="creation-footer">
          <div class="footer-left">
            <button
              v-if="actionMode === 'create'"
              type="button"
              class="btn-secondary"
              :disabled="previewing || submitting || busy"
              @click="handlePreview"
            >
              {{ previewing ? m.loadingText : m.npcPreviewBtn }}
            </button>
          </div>
          <div class="footer-right">
            <button type="button" class="btn-ghost" :disabled="submitting || busy" @click="handleCancel">
              {{ m.npcCancelBtn }}
            </button>
            <button type="submit" class="btn-primary" :disabled="submitting || busy">
              {{
                actionMode === 'bind_existing'
                  ? m.npcSubmitBindBtn
                  : submitting || busy
                    ? m.loadingText
                    : m.npcSubmitCreateBtn
              }}
            </button>
          </div>
        </footer>
      </form>
    </div>
  </dialog>
</template>

<style scoped>
.creation-dialog {
  border: 1px solid rgba(154, 109, 56, 0.45);
  border-radius: 14px;
  padding: 0;
  max-width: min(640px, 94vw);
  width: 100%;
  background: rgba(255, 251, 240, 0.98);
  color: #3a2d1e;
  box-shadow: 0 22px 60px rgba(28, 18, 8, 0.45);
}

.creation-dialog::backdrop {
  background: rgba(18, 13, 8, 0.65);
  backdrop-filter: blur(3px);
}

.creation-sheet {
  padding: 1.25rem 1.4rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.creation-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  border-bottom: 1px solid rgba(154, 109, 56, 0.22);
  padding-bottom: 0.75rem;
}

.creation-header h2 {
  margin: 0;
  font-size: 1.15rem;
  color: #4a3520;
}

.step-pill {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  background: rgba(154, 109, 56, 0.14);
  color: #6b4822;
  font-size: 0.78rem;
  font-weight: 600;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  margin-bottom: 0.35rem;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

.help-circle-btn,
.close-x-btn {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1px solid rgba(154, 109, 56, 0.4);
  background: rgba(255, 248, 232, 0.95);
  color: #5c4a35;
  font-weight: 700;
  cursor: pointer;
}

.inline-help-box {
  background: rgba(242, 231, 207, 0.7);
  border: 1px solid rgba(154, 109, 56, 0.3);
  border-radius: 8px;
  padding: 0.65rem 0.85rem;
  font-size: 0.86rem;
  line-height: 1.5;
}

.inline-help-box p {
  margin: 0 0 0.35rem;
}

.kb-hint {
  margin: 0 !important;
  color: #7c654a;
  font-size: 0.8rem;
}

.dialogue-draft-banner {
  background: rgba(246, 238, 220, 0.85);
  border-left: 3px solid #9a6d38;
  padding: 0.55rem 0.8rem;
  border-radius: 6px;
  font-size: 0.85rem;
}

.dialogue-draft-banner blockquote {
  margin: 0.25rem 0 0;
  font-style: italic;
  color: #4f3d29;
}

.creation-form {
  display: flex;
  flex-direction: column;
  gap: 0.8rem;
}

.mode-radio-row,
.inline-radios {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.radio-card,
.inline-radio-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  border: 1px solid rgba(154, 109, 56, 0.35);
  border-radius: 8px;
  padding: 0.4rem 0.75rem;
  cursor: pointer;
  background: rgba(255, 255, 255, 0.6);
  font-size: 0.88rem;
}

.radio-card.active,
.inline-radio-pill.active {
  border-color: #8c5a28;
  background: rgba(154, 109, 56, 0.16);
  font-weight: 600;
}

.field-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

.field-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.65rem;
}

@media (max-width: 560px) {
  .field-grid-2,
  .field-grid-3 {
    grid-template-columns: 1fr;
  }
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
}

.field-group label,
.field-label-text {
  font-size: 0.84rem;
  font-weight: 600;
  color: #55402a;
}

.field-input {
  border: 1px solid rgba(154, 109, 56, 0.38);
  border-radius: 8px;
  padding: 0.45rem 0.65rem;
  background: rgba(255, 255, 255, 0.88);
  color: #2d2013;
  font-size: 0.9rem;
}

.field-hint {
  font-size: 0.76rem;
  color: #7c654a;
}

.checkbox-row {
  background: rgba(247, 239, 222, 0.65);
  border-radius: 8px;
  padding: 0.55rem 0.75rem;
}

.checkbox-label {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  cursor: pointer;
  font-size: 0.88rem;
}

.checkbox-label small {
  display: block;
  color: #7c654a;
  font-size: 0.77rem;
}

.checkbox-align {
  justify-content: flex-end;
}

.preview-summary-card {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  background: rgba(235, 243, 228, 0.75);
  border: 1px solid rgba(85, 130, 72, 0.35);
  border-radius: 8px;
  padding: 0.55rem 0.75rem;
  font-size: 0.86rem;
}

.error-banner {
  margin: 0;
  background: rgba(185, 45, 45, 0.1);
  border: 1px solid rgba(185, 45, 45, 0.35);
  color: #8f1d1d;
  border-radius: 8px;
  padding: 0.5rem 0.75rem;
  font-size: 0.86rem;
}

.creation-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  border-top: 1px solid rgba(154, 109, 56, 0.2);
  padding-top: 0.75rem;
}

.footer-right {
  display: flex;
  gap: 0.5rem;
}

.btn-primary {
  background: #7c4e24;
  color: #fff9ee;
  border: none;
  border-radius: 8px;
  padding: 0.5rem 1rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-secondary {
  background: rgba(154, 109, 56, 0.15);
  color: #5c3c1c;
  border: 1px solid rgba(154, 109, 56, 0.35);
  border-radius: 8px;
  padding: 0.48rem 0.85rem;
  cursor: pointer;
}

.filter-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.filter-count-pill {
  font-size: 0.74rem;
  color: #6b5742;
  background: rgba(154, 109, 56, 0.12);
  border: 1px solid rgba(154, 109, 56, 0.25);
  border-radius: 999px;
  padding: 0.08rem 0.5rem;
}

.filter-input {
  margin-bottom: 0.35rem;
}

.btn-ghost {
  background: transparent;
  color: #6b5742;
  border: 1px solid rgba(154, 109, 56, 0.28);
  border-radius: 8px;
  padding: 0.48rem 0.85rem;
  cursor: pointer;
}
</style>
