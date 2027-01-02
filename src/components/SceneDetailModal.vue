<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { getCreationMessages } from '@/i18n/creationMessages'
import {
  normalizeSupportedLocale,
  translateLocationDisplay,
  translateSceneCondition,
  translateSceneObjectName,
} from '@/i18n/gameTerms'
import type { SupportedLocale } from '@/i18n/locales'
import type { LocationDetailView, SceneSnapshot } from '@/types/rpg'

const props = withDefaults(
  defineProps<{
    open: boolean
    locationId: string
    worldId: string
    roomId: string
    characterId: string
    starTimestamp?: number
    initialScene?: SceneSnapshot | null
    locale: SupportedLocale | string
    apiBaseUrl: string
    token?: string | null
  }>(),
  {
    starTimestamp: 0,
    initialScene: null,
    token: null,
  },
)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'updated', view: LocationDetailView): void
}>()

const resolvedLocale = computed(() => normalizeSupportedLocale(props.locale))
const m = computed(() => getCreationMessages(resolvedLocale.value))
const dialogRef = ref<HTMLDialogElement | null>(null)
const closeBtnRef = ref<HTMLButtonElement | null>(null)

const loading = ref(false)
const saving = ref(false)
const editing = ref(false)
const errorMessage = ref('')
const successMessage = ref('')
const detail = ref<LocationDetailView | null>(null)

const editName = ref('')
const editSubtitle = ref('')
const editDescription = ref('')
const editEnvType = ref('outdoor_mild')
const editSecurity = ref('normal')
const editTraffic = ref('medium')
let activeFetchCtrl: AbortController | null = null

function seedFromInitialScene(): void {
  const seed = props.initialScene
  if (!seed || seed.location_id !== props.locationId) {
    detail.value = null
    return
  }
  detail.value = {
    location: {
      id: props.locationId,
      world_id: props.worldId,
      name: seed.location,
      display_name: seed.location,
      subtitle: seed.location_subtitle,
      translations: seed.location_translations,
      subtitle_translations: seed.location_subtitle_translations,
      map_icon: seed.map_icon,
      center_x: seed.pos_x ?? 0,
      center_y: seed.pos_y ?? 0,
      center_z: seed.pos_z ?? 0,
      min_x: 0,
      max_x: 0,
      min_y: 0,
      max_y: 0,
      min_z: 0,
      max_z: 0,
      description: seed.location_summary,
    },
    display_name: seed.location,
    display_subtitle: seed.location_subtitle,
    status: seed.location_status || 'intact',
    summary: seed.location_summary,
    visual_url: seed.location_visual_url,
    visible_objects: (seed.visible_objects ?? []).map((o) => ({
      id: o.id,
      name: o.name,
      status: o.status,
    })),
    parent_macro_region: null,
    can_edit: false,
  }
  editName.value = seed.location || ''
  editSubtitle.value = seed.location_subtitle || ''
  editDescription.value = seed.location_summary || ''
}

async function loadDetail(): Promise<void> {
  if (!props.locationId) return
  activeFetchCtrl?.abort()
  const ctrl = new AbortController()
  activeFetchCtrl = ctrl
  const targetLocId = props.locationId

  loading.value = true
  errorMessage.value = ''
  successMessage.value = ''
  editing.value = false
  try {
    const qs = new URLSearchParams({
      character_id: props.characterId || '',
      locale: String(props.locale || 'zh-TW'),
      as_of_star_timestamp: String(props.starTimestamp || 0),
    })
    const res = await fetch(
      `${props.apiBaseUrl}/v1/worlds/${encodeURIComponent(props.worldId || 'world-default')}/locations/${encodeURIComponent(targetLocId)}/detail?${qs.toString()}`,
      {
        credentials: 'include',
        signal: ctrl.signal,
        headers: {
          ...(props.token ? { Authorization: `Bearer ${props.token}` } : {}),
        },
      },
    )
    const json = await res.json().catch(() => ({}))
    if (ctrl.signal.aborted || props.locationId !== targetLocId) return
    if (!res.ok || !json?.data) {
      errorMessage.value = json?.message || m.value.errRequestFailed
      return
    }
    const v = json.data as LocationDetailView
    detail.value = v
    editName.value = v.display_name || v.location?.name || ''
    editSubtitle.value = v.display_subtitle || v.location?.subtitle || ''
    editDescription.value = v.summary || v.location?.description || ''
    editEnvType.value = v.location?.environment_type || 'outdoor_mild'
    editSecurity.value = v.location?.security_level || 'normal'
    editTraffic.value = v.location?.traffic_level || 'medium'
  } catch (err) {
    if (ctrl.signal.aborted) return
    errorMessage.value = err instanceof Error ? err.message : m.value.errRequestFailed
  } finally {
    if (activeFetchCtrl === ctrl) {
      loading.value = false
    }
  }
}

watch(
  () => [props.open, props.locationId] as const,
  async ([isOpen]) => {
    if (isOpen) {
      seedFromInitialScene()
      await nextTick()
      const dlg = dialogRef.value
      if (dlg && !dlg.open) {
        dlg.showModal?.()
      }
      closeBtnRef.value?.focus()
      void loadDetail()
    } else {
      activeFetchCtrl?.abort()
      const dlg = dialogRef.value
      if (dlg && dlg.open) {
        dlg.close?.()
      }
    }
  },
  { immediate: true },
)

async function saveEdits(): Promise<void> {
  if (!detail.value || saving.value) return
  saving.value = true
  errorMessage.value = ''
  successMessage.value = ''
  try {
    const res = await fetch(
      `${props.apiBaseUrl}/v1/worlds/${encodeURIComponent(props.worldId || 'world-default')}/locations/${encodeURIComponent(props.locationId)}`,
      {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(props.token ? { Authorization: `Bearer ${props.token}` } : {}),
        },
        body: JSON.stringify({
          room_id: props.roomId,
          character_id: props.characterId,
          name: editName.value.trim(),
          subtitle: editSubtitle.value.trim(),
          description: editDescription.value.trim(),
          environment_type: editEnvType.value,
          security_level: editSecurity.value,
          traffic_level: editTraffic.value,
          locale: props.locale,
          star_timestamp: props.starTimestamp || 0,
        }),
      },
    )
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      errorMessage.value =
        json?.code === 'OUT_OF_WORLD_CONCEPT'
          ? m.value.errOutOfWorld
          : json?.code === 'CREATION_FORBIDDEN'
            ? m.value.errForbidden
            : json?.message || m.value.errRequestFailed
      return
    }
    if (json?.data) {
      detail.value = json.data as LocationDetailView
      editing.value = false
      successMessage.value = m.value.sceneEditSuccess
      emit('updated', detail.value)
    }
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : m.value.errRequestFailed
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <dialog
    ref="dialogRef"
    class="detail-dialog"
    aria-labelledby="scene-detail-title"
    @cancel.prevent="emit('close')"
  >
    <div v-if="open" class="detail-sheet">
      <header class="detail-header">
        <div>
          <h2 id="scene-detail-title">
            {{ detail?.location?.map_icon || '📍' }}
            {{
              detail
                ? translateLocationDisplay(detail.location?.name || detail.display_name, resolvedLocale, detail.location?.translations)
                : m.sceneDetailTitle
            }}
          </h2>
          <p v-if="detail?.display_subtitle" class="subtitle-text">{{ detail.display_subtitle }}</p>
        </div>
        <button ref="closeBtnRef" type="button" class="close-x-btn" :aria-label="m.closeBtn" @click="emit('close')">✕</button>
      </header>

      <div v-if="loading && !detail" class="loading-box">{{ m.loadingText }}</div>

      <template v-else-if="detail">
        <div v-if="detail.visual_url" class="scene-visual-wrap">
          <img :src="detail.visual_url" :alt="detail.display_name" class="scene-visual-img" />
        </div>

        <div class="detail-info">
          <p class="info-row">
            <strong>{{ m.sceneStatusLabel }}：</strong>{{ translateSceneCondition(detail.status, resolvedLocale) }}
          </p>
          <p v-if="detail.parent_macro_region" class="info-row">
            <strong>{{ m.sceneParentMacroLabel }}：</strong>{{ detail.parent_macro_region.name }}
          </p>
          <p v-if="detail.summary" class="info-row">
            {{ detail.summary }}
          </p>

          <div class="objects-section">
            <h3>{{ m.sceneVisibleObjectsLabel }}</h3>
            <ul v-if="detail.visible_objects?.length" class="objects-list">
              <li v-for="obj in detail.visible_objects" :key="obj.id">
                {{ obj.display_name || translateSceneObjectName(obj, resolvedLocale) }}
                <span v-if="obj.quantity && obj.quantity > 1">×{{ obj.quantity }}</span>
              </li>
            </ul>
            <p v-else class="muted-empty">{{ m.sceneNoVisibleObjects }}</p>
          </div>
        </div>

        <section v-if="detail.can_edit" class="creator-edit-panel">
          <div class="edit-header">
            <h3>{{ m.sceneEditSectionTitle }}</h3>
            <button type="button" class="btn-secondary" @click="editing = !editing">
              {{ editing ? m.closeBtn : '✏️' }}
            </button>
          </div>

          <form v-if="editing" class="edit-form" @submit.prevent="saveEdits">
            <div class="field-grid-2">
              <div class="field-group">
                <label for="edit-loc-name">{{ m.sceneNameLabel }}</label>
                <input id="edit-loc-name" v-model="editName" type="text" required class="field-input" />
              </div>

              <div class="field-group">
                <label for="edit-loc-subtitle">{{ m.sceneSubtitleLabel }}</label>
                <input id="edit-loc-subtitle" v-model="editSubtitle" type="text" class="field-input" />
              </div>
            </div>

            <div class="field-grid-3">
              <div class="field-group">
                <label for="edit-loc-env">{{ m.sceneEnvTypeLabel }}</label>
                <select id="edit-loc-env" v-model="editEnvType" class="field-input">
                  <option value="indoor">{{ m.sceneEnvIndoor }}</option>
                  <option value="outdoor_mild">{{ m.sceneEnvOutdoorMild }}</option>
                  <option value="harsh">{{ m.sceneEnvHarsh }}</option>
                </select>
              </div>
              <div class="field-group">
                <label for="edit-loc-sec">{{ m.sceneSecurityLabel }}</label>
                <select id="edit-loc-sec" v-model="editSecurity" class="field-input">
                  <option value="strict">{{ m.sceneSecStrict }}</option>
                  <option value="normal">{{ m.sceneSecNormal }}</option>
                  <option value="lawless">{{ m.sceneSecLawless }}</option>
                </select>
              </div>
              <div class="field-group">
                <label for="edit-loc-traf">{{ m.sceneTrafficLabel }}</label>
                <select id="edit-loc-traf" v-model="editTraffic" class="field-input">
                  <option value="quiet">{{ m.sceneTrafQuiet }}</option>
                  <option value="medium">{{ m.sceneTrafMedium }}</option>
                  <option value="bustling">{{ m.sceneTrafBustling }}</option>
                </select>
              </div>
            </div>

            <div class="field-group">
              <label for="edit-loc-desc">{{ m.sceneDescLabel }}</label>
              <textarea id="edit-loc-desc" v-model="editDescription" rows="3" class="field-input" />
            </div>

            <div>
              <button type="submit" class="btn-primary" :disabled="saving">
                {{ saving ? m.sceneSavingEditBtn : m.sceneSaveEditBtn }}
              </button>
            </div>
          </form>
        </section>
      </template>

      <p v-if="successMessage" class="success-banner">{{ successMessage }}</p>
      <p v-if="errorMessage" class="error-banner" role="alert">{{ errorMessage }}</p>
    </div>
  </dialog>
</template>

<style scoped>
.detail-dialog {
  border: 1px solid rgba(154, 109, 56, 0.45);
  border-radius: 14px;
  padding: 0;
  max-width: min(680px, 94vw);
  width: 100%;
  background: rgba(255, 251, 240, 0.98);
  color: #3a2d1e;
  box-shadow: 0 22px 60px rgba(28, 18, 8, 0.45);
}

.detail-dialog::backdrop {
  background: rgba(18, 13, 8, 0.65);
  backdrop-filter: blur(3px);
}

.detail-sheet {
  padding: 1.25rem 1.4rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  border-bottom: 1px solid rgba(154, 109, 56, 0.22);
  padding-bottom: 0.7rem;
}

.detail-header h2 {
  margin: 0;
  font-size: 1.18rem;
}

.subtitle-text {
  margin: 0.2rem 0 0;
  font-size: 0.86rem;
  color: #7c654a;
}

.close-x-btn {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1px solid rgba(154, 109, 56, 0.4);
  background: rgba(255, 248, 232, 0.95);
  cursor: pointer;
}

.scene-visual-wrap {
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid rgba(154, 109, 56, 0.35);
}

.scene-visual-img {
  width: 100%;
  max-height: 220px;
  object-fit: cover;
  display: block;
}

.info-row {
  margin: 0 0 0.45rem;
  font-size: 0.9rem;
  line-height: 1.5;
}

.objects-section h3 {
  font-size: 0.88rem;
  margin: 0.65rem 0 0.3rem;
}

.objects-list {
  margin: 0;
  padding-left: 1.2rem;
  font-size: 0.86rem;
}

.muted-empty {
  color: #827362;
  font-size: 0.84rem;
}

.creator-edit-panel {
  border-top: 1px dashed rgba(154, 109, 56, 0.35);
  padding-top: 0.75rem;
}

.edit-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;
}

.edit-header h3 {
  margin: 0;
  font-size: 0.95rem;
}

.edit-form {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.field-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.65rem;
}

.field-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.6rem;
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
  gap: 0.25rem;
}

.field-group label {
  font-size: 0.82rem;
  font-weight: 600;
}

.field-input {
  border: 1px solid rgba(154, 109, 56, 0.38);
  border-radius: 8px;
  padding: 0.42rem 0.6rem;
  background: rgba(255, 255, 255, 0.9);
}

.btn-primary {
  background: #7c4e24;
  color: #fff9ee;
  border: none;
  border-radius: 8px;
  padding: 0.48rem 0.95rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-secondary {
  background: rgba(154, 109, 56, 0.14);
  color: #5c3c1c;
  border: 1px solid rgba(154, 109, 56, 0.35);
  border-radius: 8px;
  padding: 0.32rem 0.65rem;
  cursor: pointer;
}

.success-banner {
  margin: 0;
  background: rgba(65, 130, 75, 0.12);
  border: 1px solid rgba(65, 130, 75, 0.35);
  color: #26592e;
  border-radius: 8px;
  padding: 0.5rem 0.75rem;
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
</style>
