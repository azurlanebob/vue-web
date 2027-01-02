<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { getCreationMessages } from '@/i18n/creationMessages'
import {
  normalizeGenderKey,
  normalizeSupportedLocale,
  translateBodyType,
  translateGender,
  translateNpcRelationship,
  translateRaceInfo,
} from '@/i18n/gameTerms'
import type { SupportedLocale } from '@/i18n/locales'
import type { NpcDetailView, NpcProfile, WorldRaceConfig } from '@/types/rpg'

const props = withDefaults(
  defineProps<{
    open: boolean
    npcId: string
    worldId: string
    roomId: string
    characterId: string
    starTimestamp?: number
    worldRaces?: WorldRaceConfig[]
    initialNpc?: NpcProfile | null
    locale: SupportedLocale | string
    apiBaseUrl: string
    token?: string | null
    liveAvatarUrl?: string | null
  }>(),
  {
    starTimestamp: 0,
    worldRaces: () => [],
    initialNpc: null,
    token: null,
    liveAvatarUrl: null,
  },
)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'updated', view: NpcDetailView): void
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
const detail = ref<NpcDetailView | null>(null)
const displayAvatarUrl = computed(() => props.liveAvatarUrl || detail.value?.avatar_url || '')

const editAppearance = ref('')
const editDemeanor = ref('')
const editSpeakingStyle = ref('')
const editStoryBackground = ref('')
const editMobility = ref<'transient' | 'anchored' | 'companion'>('transient')
let activeFetchCtrl: AbortController | null = null

function seedFromInitialNpc(): void {
  const seed = props.initialNpc
  if (!seed || seed.id !== props.npcId) {
    detail.value = null
    return
  }
  const appSum = seed.appearanceSummary || seed.bio || ''
  detail.value = {
    id: seed.id,
    display_name: seed.name,
    known_by_viewer: seed.knownByViewer ?? true,
    entity_kind: seed.entity_kind || 'sentient',
    can_speak: seed.can_speak ?? seed.entity_kind !== 'creature',
    race: seed.race || '人類',
    gender: seed.gender || '',
    body_type: seed.bodyType || '',
    size_tier: seed.sizeTier || 'medium',
    mobility: seed.mobility || 'transient',
    home_location: seed.homeLocation || '',
    appearance_summary: appSum,
    avatar_url: props.liveAvatarUrl || seed.avatar || '',
    relationship_label: '',
    known_facts: [],
    can_edit: false,
    race_locked: true,
    gender_locked: true,
  }
  editAppearance.value = appSum
  editMobility.value =
    seed.mobility === 'anchored' || seed.mobility === 'companion' ? seed.mobility : 'transient'
}

async function loadDetail(): Promise<void> {
  if (!props.npcId) return
  activeFetchCtrl?.abort()
  const ctrl = new AbortController()
  activeFetchCtrl = ctrl
  const targetNpcId = props.npcId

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
      `${props.apiBaseUrl}/v1/worlds/${encodeURIComponent(props.worldId || 'world-default')}/npcs/${encodeURIComponent(targetNpcId)}/detail?${qs.toString()}`,
      {
        credentials: 'include',
        signal: ctrl.signal,
        headers: {
          ...(props.token ? { Authorization: `Bearer ${props.token}` } : {}),
        },
      },
    )
    const json = await res.json().catch(() => ({}))
    if (ctrl.signal.aborted || props.npcId !== targetNpcId) return
    if (!res.ok || !json?.data) {
      errorMessage.value = json?.message || m.value.errRequestFailed
      return
    }
    const v = json.data as NpcDetailView
    detail.value = v
    editAppearance.value = v.appearance_summary || ''
    editDemeanor.value = v.outward_demeanor || ''
    editSpeakingStyle.value = v.speaking_style || ''
    editStoryBackground.value = v.story_background || ''
    editMobility.value =
      v.mobility === 'anchored' || v.mobility === 'companion' ? v.mobility : 'transient'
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
  () => [props.open, props.npcId] as const,
  async ([isOpen]) => {
    if (isOpen) {
      seedFromInitialNpc()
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
      `${props.apiBaseUrl}/v1/worlds/${encodeURIComponent(props.worldId || 'world-default')}/npcs/${encodeURIComponent(props.npcId)}`,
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
          appearance_summary: editAppearance.value.trim(),
          outward_demeanor: editDemeanor.value.trim(),
          speaking_style: editSpeakingStyle.value.trim(),
          story_background: editStoryBackground.value.trim(),
          mobility: editMobility.value,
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
      detail.value = json.data as NpcDetailView
      editing.value = false
      successMessage.value = m.value.npcEditSuccess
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
    aria-labelledby="npc-detail-title"
    @cancel.prevent="emit('close')"
  >
    <div v-if="open" class="detail-sheet">
      <header class="detail-header">
        <div>
          <h2 id="npc-detail-title">{{ detail?.display_name || m.npcDetailTitle }}</h2>
          <div v-if="detail" class="meta-chips">
            <span class="meta-chip">{{ translateRaceInfo(detail.race, resolvedLocale, worldRaces).name }}</span>
            <span v-if="detail.gender && normalizeGenderKey(detail.gender) !== '未指定'" class="meta-chip">
              {{ translateGender(detail.gender, resolvedLocale) }}
            </span>
            <span v-if="detail.body_type" class="meta-chip">
              {{ translateBodyType(detail.body_type, resolvedLocale) }}
            </span>
            <span v-if="!detail.known_by_viewer" class="meta-chip muted">{{ m.npcUnknownNameBadge }}</span>
          </div>
        </div>
        <button ref="closeBtnRef" type="button" class="close-x-btn" :aria-label="m.closeBtn" @click="emit('close')">✕</button>
      </header>

      <div v-if="loading && !detail" class="loading-box">{{ m.loadingText }}</div>

      <template v-else-if="detail">
        <div class="detail-body">
          <div v-if="displayAvatarUrl" class="portrait-box">
            <img :src="displayAvatarUrl" :alt="detail.display_name" class="portrait-img" />
          </div>

          <div class="detail-info">
            <p class="info-row">
              <strong>{{ m.npcRelationshipLabel }}：</strong>{{ loading && !detail.relationship_label ? m.loadingText : translateNpcRelationship(detail.relationship_label, resolvedLocale) }}
            </p>
            <p class="info-row">
              <strong>{{ m.npcAppearanceLabel }}：</strong>{{ detail.appearance_summary }}
            </p>
            <p v-if="detail.outward_demeanor" class="info-row">
              <strong>{{ m.npcDemeanorLabel }}：</strong>{{ detail.outward_demeanor }}
            </p>
            <p v-if="detail.speaking_style && detail.can_speak" class="info-row">
              <strong>{{ m.npcSpeakingStyleLabel }}：</strong>{{ detail.speaking_style }}
            </p>

            <div class="facts-section">
              <h3>{{ m.npcKnownFactsLabel }}</h3>
              <ul v-if="detail.known_facts?.length" class="facts-list">
                <li v-for="(fact, i) in detail.known_facts" :key="fact.id || i" :class="{ suspected: fact.is_suspected }">
                  {{ fact.fact_summary }}
                </li>
              </ul>
              <p v-else class="muted-empty">{{ m.npcNoKnownFacts }}</p>
            </div>
          </div>
        </div>

        <section v-if="detail.can_edit" class="creator-edit-panel">
          <div class="edit-header">
            <h3>{{ m.npcEditSectionTitle }}</h3>
            <button type="button" class="btn-secondary" @click="editing = !editing">
              {{ editing ? m.closeBtn : '✏️' }}
            </button>
          </div>
          <p class="locked-note">{{ m.npcEditLockedNotice }}</p>

          <form v-if="editing" class="edit-form" @submit.prevent="saveEdits">
            <div class="locked-badges">
              <span class="locked-badge">{{ m.npcRaceLabel }}：{{ translateRaceInfo(detail.race, resolvedLocale, worldRaces).name }} 🔒</span>
              <span class="locked-badge">{{ m.npcGenderLabel }}：{{ translateGender(detail.gender, resolvedLocale) }} 🔒</span>
            </div>

            <div class="field-group">
              <label for="edit-npc-appearance">{{ m.npcAppearanceLabel }}</label>
              <textarea id="edit-npc-appearance" v-model="editAppearance" rows="2" class="field-input" />
            </div>

            <div class="field-grid-2">
              <div class="field-group">
                <label for="edit-npc-demeanor">{{ m.npcDemeanorLabel }}</label>
                <input id="edit-npc-demeanor" v-model="editDemeanor" type="text" class="field-input" />
              </div>

              <div v-if="detail.can_speak" class="field-group">
                <label for="edit-npc-style">{{ m.npcSpeakingStyleLabel }}</label>
                <input id="edit-npc-style" v-model="editSpeakingStyle" type="text" class="field-input" />
              </div>
            </div>

            <div class="field-group">
              <label for="edit-npc-mobility">{{ m.npcMobilityLabel }}</label>
              <select id="edit-npc-mobility" v-model="editMobility" class="field-input">
                <option value="transient">{{ m.npcMobilityTransient }}</option>
                <option value="anchored">{{ m.npcMobilityAnchored }}</option>
                <option value="companion">{{ m.npcMobilityCompanion }}</option>
              </select>
            </div>

            <div class="edit-actions">
              <button type="submit" class="btn-primary" :disabled="saving">
                {{ saving ? m.npcSavingEditBtn : m.npcSaveEditBtn }}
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
  margin: 0 0 0.3rem;
  font-size: 1.2rem;
}

.meta-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.meta-chip {
  font-size: 0.76rem;
  background: rgba(154, 109, 56, 0.14);
  color: #5f3e1d;
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
}

.meta-chip.muted {
  background: rgba(120, 110, 98, 0.15);
  color: #6a5f53;
}

.close-x-btn {
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1px solid rgba(154, 109, 56, 0.4);
  background: rgba(255, 248, 232, 0.95);
  cursor: pointer;
}

.detail-body {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
}

@media (max-width: 560px) {
  .detail-body {
    flex-direction: column;
  }
}

.portrait-box {
  flex: 0 0 160px;
}

.portrait-img {
  width: 160px;
  max-height: 240px;
  object-fit: cover;
  border-radius: 10px;
  border: 1px solid rgba(154, 109, 56, 0.35);
}

.detail-info {
  flex: 1;
  min-width: 0;
}

.info-row {
  margin: 0 0 0.5rem;
  font-size: 0.9rem;
  line-height: 1.5;
}

.facts-section h3 {
  font-size: 0.88rem;
  margin: 0.7rem 0 0.35rem;
}

.facts-list {
  margin: 0;
  padding-left: 1.2rem;
  font-size: 0.86rem;
}

.facts-list li.suspected {
  color: #7c7267;
  font-style: italic;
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
}

.edit-header h3 {
  margin: 0;
  font-size: 0.95rem;
}

.locked-note {
  margin: 0.25rem 0 0.6rem;
  font-size: 0.78rem;
  color: #7c654a;
}

.locked-badges {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 0.55rem;
}

.locked-badge {
  font-size: 0.78rem;
  background: rgba(154, 109, 56, 0.12);
  padding: 0.2rem 0.55rem;
  border-radius: 6px;
  color: #5b462e;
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
