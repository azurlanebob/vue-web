<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { getCreationMessages } from '@/i18n/creationMessages'
import { normalizeSupportedLocale } from '@/i18n/gameTerms'
import type { SupportedLocale } from '@/i18n/locales'
import type {
  ExistingLocationOption,
  PendingSceneCreationDraft,
  SceneCreationAction,
  SceneCreationPreviewResult,
  WorldMapLocation,
} from '@/types/rpg'

const props = withDefaults(
  defineProps<{
    open: boolean
    mode?: 'manual' | 'prompt'
    draft?: PendingSceneCreationDraft | null
    stepIndex?: number
    totalSteps?: number
    existingLocations?: ExistingLocationOption[]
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
    existingLocations: () => [],
    starTimestamp: 0,
    token: null,
    busy: false,
  },
)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'submit-prompt', action: SceneCreationAction): void
  (e: 'created', location: WorldMapLocation): void
}>()

const resolvedLocale = computed(() => normalizeSupportedLocale(props.locale))
const m = computed(() => getCreationMessages(resolvedLocale.value))
const dialogRef = ref<HTMLDialogElement | null>(null)
const firstInputRef = ref<HTMLElement | null>(null)

const showHelp = ref(false)
const actionChoice = ref<'create' | 'create_default' | 'bind_existing' | 'stay'>('create')
const locationName = ref('')
const subtitle = ref('')
const scaleTier = ref('outpost_park')
const macroTerrain = ref('forest')
const environmentType = ref('outdoor_mild')
const securityLevel = ref('normal')
const trafficLevel = ref('medium')
const description = ref('')
const moveImmediately = ref(true)
const independentCoords = ref(false)
const existingLocId = ref('')
const existingLocFilter = ref('')
const existingLocFilterInputRef = ref<HTMLInputElement | null>(null)
const existingLocSelectRef = ref<HTMLSelectElement | null>(null)

const previewing = ref(false)
const submitting = ref(false)
const errorMessage = ref('')
const previewBanner = ref<SceneCreationPreviewResult | null>(null)

const mergedExistingLocs = computed<ExistingLocationOption[]>(() => {
  if (props.draft?.existing_locations?.length) return props.draft.existing_locations
  return props.existingLocations ?? []
})

const filteredExistingLocs = computed<ExistingLocationOption[]>(() => {
  const q = existingLocFilter.value.trim().toLowerCase()
  if (!q) return mergedExistingLocs.value
  return mergedExistingLocs.value.filter((loc) =>
    [loc.display_name || '', loc.name, loc.subtitle || '', loc.environment_type || '', loc.location_kind || '']
      .join(' ')
      .toLowerCase()
      .includes(q),
  )
})

watch(filteredExistingLocs, (list) => {
  if (!list.some((loc) => loc.id === existingLocId.value)) {
    existingLocId.value = list[0]?.id || ''
  }
})

watch(actionChoice, async (choice) => {
  if (choice === 'bind_existing' && props.open) {
    await nextTick()
    existingLocFilterInputRef.value?.focus()
  }
})

function resetFromProps(): void {
  errorMessage.value = ''
  previewBanner.value = null
  showHelp.value = false
  actionChoice.value = 'create'
  independentCoords.value = false
  existingLocFilter.value = ''

  if (props.draft) {
    locationName.value = props.draft.location_name || ''
    subtitle.value = props.draft.subtitle || ''
    scaleTier.value = props.draft.scale_tier || 'outpost_park'
    macroTerrain.value = props.draft.macro_terrain || 'forest'
    environmentType.value = props.draft.environment_type || 'outdoor_mild'
    securityLevel.value = props.draft.security_level || 'normal'
    trafficLevel.value = props.draft.traffic_level || 'medium'
    description.value = props.draft.description || ''
    moveImmediately.value = props.draft.move_immediately ?? true
  } else {
    locationName.value = ''
    subtitle.value = ''
    scaleTier.value = 'outpost_park'
    macroTerrain.value = 'forest'
    environmentType.value = 'outdoor_mild'
    securityLevel.value = 'normal'
    trafficLevel.value = 'medium'
    description.value = ''
    moveImmediately.value = true
  }
  existingLocId.value = mergedExistingLocs.value[0]?.id || ''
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

function resolveErrorText(code: string | undefined, fallbackMsg: string): string {
  if (code === 'OUT_OF_WORLD_CONCEPT') return m.value.errOutOfWorld
  return fallbackMsg || m.value.errRequestFailed
}

async function handlePreview(): Promise<void> {
  if (!locationName.value.trim() || previewing.value) return
  previewing.value = true
  errorMessage.value = ''
  previewBanner.value = null
  try {
    const res = await fetch(`${props.apiBaseUrl}/v1/worlds/${encodeURIComponent(props.worldId || 'world-default')}/locations/preview`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(props.token ? { Authorization: `Bearer ${props.token}` } : {}),
      },
      body: JSON.stringify({
        room_id: props.roomId,
        character_id: props.characterId,
        location_name: locationName.value.trim(),
        subtitle: subtitle.value.trim(),
        environment_type: environmentType.value,
        scale_tier: scaleTier.value,
        macro_terrain: scaleTier.value === 'macro_domain' ? macroTerrain.value : '',
        description: description.value.trim(),
        independent_coords: independentCoords.value,
        star_timestamp: props.starTimestamp || 0,
      }),
    })
    const json = await res.json().catch(() => ({}))
    const data = json?.data as SceneCreationPreviewResult | undefined
    if (data && !data.valid) {
      errorMessage.value = resolveErrorText(data.reason_code, data.message || '')
    } else if (data) {
      previewBanner.value = data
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

  if (props.mode === 'prompt') {
    if (actionChoice.value === 'stay') {
      emit('submit-prompt', { draft_id: props.draft?.draft_id, action: 'stay' })
      return
    }
    if (actionChoice.value === 'create_default') {
      emit('submit-prompt', {
        draft_id: props.draft?.draft_id,
        action: 'create_default',
        move_immediately: true,
      })
      return
    }
    if (actionChoice.value === 'bind_existing') {
      if (!existingLocId.value) return
      emit('submit-prompt', {
        draft_id: props.draft?.draft_id,
        action: 'bind_existing',
        existing_loc_id: existingLocId.value,
        alias_to_add: props.draft?.location_name || '',
      })
      return
    }
  }

  if (!locationName.value.trim()) {
    errorMessage.value = m.value.sceneNamePlaceholder
    return
  }

  if (props.mode === 'prompt') {
    emit('submit-prompt', {
      draft_id: props.draft?.draft_id,
      action: 'create',
      location_name: locationName.value.trim(),
      subtitle: subtitle.value.trim(),
      environment_type: environmentType.value,
      scale_tier: scaleTier.value,
      macro_terrain: scaleTier.value === 'macro_domain' ? macroTerrain.value : '',
      security_level: securityLevel.value,
      traffic_level: trafficLevel.value,
      description: description.value.trim(),
      move_immediately: moveImmediately.value,
      independent_coords: independentCoords.value,
    })
    return
  }

  submitting.value = true
  try {
    const res = await fetch(`${props.apiBaseUrl}/v1/worlds/${encodeURIComponent(props.worldId || 'world-default')}/locations`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(props.token ? { Authorization: `Bearer ${props.token}` } : {}),
      },
      body: JSON.stringify({
        room_id: props.roomId,
        character_id: props.characterId,
        location_name: locationName.value.trim(),
        subtitle: subtitle.value.trim(),
        environment_type: environmentType.value,
        scale_tier: scaleTier.value,
        macro_terrain: scaleTier.value === 'macro_domain' ? macroTerrain.value : '',
        security_level: securityLevel.value,
        traffic_level: trafficLevel.value,
        description: description.value.trim(),
        move_immediately: moveImmediately.value,
        independent_coords: independentCoords.value,
        locale: props.locale,
        star_timestamp: props.starTimestamp || 0,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      errorMessage.value = resolveErrorText(json?.code, json?.message)
      return
    }
    if (json?.data?.location) {
      emit('created', json.data.location as WorldMapLocation)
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
      action: props.draft?.from_explicit_move ? 'bind_existing' : 'stay',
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
    aria-labelledby="scene-creation-title"
    @cancel.prevent="handleCancel"
    @keydown="handleKeydown"
  >
    <div v-if="open" class="creation-sheet">
      <header class="creation-header">
        <div>
          <div v-if="totalSteps > 1" class="step-pill">
            {{ m.stepBadgeTemplate.replace('{step}', String(stepIndex)).replace('{total}', String(totalSteps)) }}
          </div>
          <h2 id="scene-creation-title">
            {{ mode === 'prompt' ? m.sceneModalTitlePrompt : m.sceneModalTitleManual }}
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
        <p>{{ m.toolbarHelpSceneBody }}</p>
        <p class="kb-hint">{{ m.keyboardHint }}</p>
      </div>

      <div v-if="mode === 'prompt' && draft?.source_quote" class="dialogue-draft-banner">
        <div class="banner-title">{{ m.dialogueDraftHint }}</div>
        <blockquote>「{{ draft.source_quote }}」</blockquote>
      </div>

      <div v-if="draft?.parent_macro_region" class="macro-fuse-notice">
        {{ m.sceneParentMacroFuseHint.replace('{macro}', draft.parent_macro_region.name) }}
      </div>

      <form class="creation-form" @submit.prevent="handleSubmit">
        <div v-if="mode === 'prompt'" class="choice-stack" role="radiogroup">
          <label class="choice-item" :class="{ active: actionChoice === 'create' }">
            <input ref="firstInputRef" v-model="actionChoice" type="radio" name="scene-action" value="create" />
            <span>{{ m.sceneActionCreate }}</span>
          </label>
          <label class="choice-item" :class="{ active: actionChoice === 'create_default' }">
            <input v-model="actionChoice" type="radio" name="scene-action" value="create_default" />
            <span>{{ m.sceneActionQuickDefault }}</span>
          </label>
          <label
            v-if="mergedExistingLocs.length > 0"
            class="choice-item"
            :class="{ active: actionChoice === 'bind_existing' }"
          >
            <input v-model="actionChoice" type="radio" name="scene-action" value="bind_existing" />
            <span>{{ m.sceneActionBindExisting }}</span>
          </label>
          <label
            v-if="!draft?.from_explicit_move"
            class="choice-item"
            :class="{ active: actionChoice === 'stay' }"
          >
            <input v-model="actionChoice" type="radio" name="scene-action" value="stay" />
            <span>{{ m.sceneActionStay }}</span>
          </label>
        </div>

        <template v-if="actionChoice === 'bind_existing'">
          <div class="field-group">
            <div class="filter-label-row">
              <label for="bind-existing-loc">{{ m.sceneExistingSelectLabel }}</label>
              <span class="filter-count-pill">{{ filteredExistingLocs.length }} / {{ mergedExistingLocs.length }}</span>
            </div>
            <input
              id="bind-existing-loc-filter"
              ref="existingLocFilterInputRef"
              v-model="existingLocFilter"
              type="search"
              class="field-input filter-input"
              :placeholder="m.sceneExistingFilterPlaceholder"
              :aria-label="m.sceneExistingFilterPlaceholder"
              @keydown.down.prevent="existingLocSelectRef?.focus()"
            />
            <select
              id="bind-existing-loc"
              ref="existingLocSelectRef"
              v-model="existingLocId"
              class="field-input"
              :disabled="filteredExistingLocs.length === 0"
            >
              <option v-if="filteredExistingLocs.length === 0" value="" disabled>
                {{ m.sceneExistingFilterNoMatch }}
              </option>
              <option v-for="loc in filteredExistingLocs" :key="loc.id" :value="loc.id">
                {{ loc.map_icon || '📍' }} {{ loc.display_name || loc.name }}
                {{ loc.subtitle ? `· ${loc.subtitle}` : '' }}
              </option>
            </select>
          </div>
        </template>

        <template v-else-if="actionChoice === 'create'">
          <div class="field-grid-2">
            <div class="field-group">
              <label for="scene-name">{{ m.sceneNameLabel }}</label>
              <input
                id="scene-name"
                :ref="mode === 'manual' ? 'firstInputRef' : undefined"
                v-model="locationName"
                type="text"
                maxlength="80"
                required
                class="field-input"
                :placeholder="m.sceneNamePlaceholder"
              />
            </div>

            <div class="field-group">
              <label for="scene-subtitle">{{ m.sceneSubtitleLabel }}</label>
              <input id="scene-subtitle" v-model="subtitle" type="text" maxlength="80" class="field-input" />
            </div>
          </div>

          <div class="field-grid-2">
            <div class="field-group">
              <label for="scene-scale">{{ m.sceneScaleTierLabel }}</label>
              <select id="scene-scale" v-model="scaleTier" class="field-input">
                <option value="small_indoor">{{ m.sceneScaleSmallIndoor }}</option>
                <option value="outpost_park">{{ m.sceneScaleOutpostPark }}</option>
                <option value="large_landmark">{{ m.sceneScaleLargeLandmark }}</option>
                <option value="macro_domain">{{ m.sceneScaleMacroDomain }}</option>
              </select>
            </div>

            <div v-if="scaleTier === 'macro_domain'" class="field-group">
              <label for="scene-macro-terrain">{{ m.sceneMacroTerrainLabel }}</label>
              <select id="scene-macro-terrain" v-model="macroTerrain" class="field-input">
                <option value="forest">{{ m.sceneTerrainForest }}</option>
                <option value="mountain">{{ m.sceneTerrainMountain }}</option>
                <option value="sea">{{ m.sceneTerrainSea }}</option>
                <option value="swamp">{{ m.sceneTerrainSwamp }}</option>
                <option value="wasteland">{{ m.sceneTerrainWasteland }}</option>
              </select>
            </div>

            <div v-else class="field-group">
              <label for="scene-env">{{ m.sceneEnvTypeLabel }}</label>
              <select id="scene-env" v-model="environmentType" class="field-input">
                <option value="indoor">{{ m.sceneEnvIndoor }}</option>
                <option value="outdoor_mild">{{ m.sceneEnvOutdoorMild }}</option>
                <option value="harsh">{{ m.sceneEnvHarsh }}</option>
              </select>
            </div>
          </div>

          <div class="field-grid-2">
            <div class="field-group">
              <label for="scene-security">{{ m.sceneSecurityLabel }}</label>
              <select id="scene-security" v-model="securityLevel" class="field-input">
                <option value="strict">{{ m.sceneSecStrict }}</option>
                <option value="normal">{{ m.sceneSecNormal }}</option>
                <option value="lawless">{{ m.sceneSecLawless }}</option>
              </select>
            </div>

            <div class="field-group">
              <label for="scene-traffic">{{ m.sceneTrafficLabel }}</label>
              <select id="scene-traffic" v-model="trafficLevel" class="field-input">
                <option value="quiet">{{ m.sceneTrafQuiet }}</option>
                <option value="medium">{{ m.sceneTrafMedium }}</option>
                <option value="bustling">{{ m.sceneTrafBustling }}</option>
              </select>
            </div>
          </div>

          <div class="field-group">
            <label for="scene-desc">{{ m.sceneDescLabel }}</label>
            <textarea
              id="scene-desc"
              v-model="description"
              rows="3"
              maxlength="1200"
              class="field-input"
              :placeholder="m.sceneDescPlaceholder"
            />
          </div>

          <div class="checkbox-row">
            <label class="checkbox-label">
              <input v-model="moveImmediately" type="checkbox" />
              <span>{{ m.sceneMoveImmediatelyLabel }}</span>
            </label>
            <label v-if="draft?.parent_macro_region" class="checkbox-label" style="margin-top: 0.35rem">
              <input v-model="independentCoords" type="checkbox" />
              <span>{{ m.sceneIndependentCoordsLabel }}</span>
            </label>
          </div>

          <div v-if="previewBanner" class="preview-summary-card">
            <strong>
              {{ previewBanner.map_icon }} {{ previewBanner.fused_landmark_name || previewBanner.location_name }}
            </strong>
            <span v-if="previewBanner.parent_macro_region">
              {{ m.sceneParentMacroLabel }}：{{ previewBanner.parent_macro_region.name }}
            </span>
          </div>
        </template>

        <p v-if="errorMessage" class="error-banner" role="alert">{{ errorMessage }}</p>

        <footer class="creation-footer">
          <div class="footer-left">
            <button
              v-if="actionChoice === 'create'"
              type="button"
              class="btn-secondary"
              :disabled="previewing || submitting || busy"
              @click="handlePreview"
            >
              {{ previewing ? m.loadingText : m.scenePreviewBtn }}
            </button>
          </div>
          <div class="footer-right">
            <button type="button" class="btn-ghost" :disabled="submitting || busy" @click="handleCancel">
              {{ m.sceneCancelBtn }}
            </button>
            <button type="submit" class="btn-primary" :disabled="submitting || busy">
              {{ submitting || busy ? m.loadingText : m.sceneSubmitBtn }}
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
  gap: 0.85rem;
}

.creation-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  border-bottom: 1px solid rgba(154, 109, 56, 0.22);
  padding-bottom: 0.7rem;
}

.creation-header h2 {
  margin: 0;
  font-size: 1.15rem;
  color: #4a3520;
}

.step-pill {
  display: inline-block;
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

.inline-help-box,
.macro-fuse-notice {
  background: rgba(242, 231, 207, 0.7);
  border: 1px solid rgba(154, 109, 56, 0.3);
  border-radius: 8px;
  padding: 0.6rem 0.8rem;
  font-size: 0.85rem;
}

.inline-help-box p {
  margin: 0 0 0.3rem;
}

.kb-hint {
  margin: 0 !important;
  color: #7c654a;
  font-size: 0.78rem;
}

.dialogue-draft-banner {
  background: rgba(246, 238, 220, 0.85);
  border-left: 3px solid #9a6d38;
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  font-size: 0.85rem;
}

.dialogue-draft-banner blockquote {
  margin: 0.25rem 0 0;
  font-style: italic;
}

.creation-form {
  display: flex;
  flex-direction: column;
  gap: 0.78rem;
}

.choice-stack {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.4rem;
}

.choice-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  border: 1px solid rgba(154, 109, 56, 0.35);
  border-radius: 8px;
  padding: 0.45rem 0.75rem;
  cursor: pointer;
  background: rgba(255, 255, 255, 0.62);
  font-size: 0.88rem;
}

.choice-item.active {
  border-color: #8c5a28;
  background: rgba(154, 109, 56, 0.16);
  font-weight: 600;
}

.field-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

@media (max-width: 560px) {
  .field-grid-2 {
    grid-template-columns: 1fr;
  }
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.28rem;
}

.field-group label {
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

.checkbox-row {
  background: rgba(247, 239, 222, 0.65);
  border-radius: 8px;
  padding: 0.5rem 0.75rem;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 0.88rem;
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
