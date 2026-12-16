<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  APPEARANCE_TEMPLATES,
  BODY_TYPE_WHITELIST,
  GENDER_WHITELIST,
  RACE_WHITELIST,
  VISIBLE_EQUIPMENT_WHITELIST,
  type PlayerCharacter,
  type StarTime,
  type VisibilityProfile,
} from '@/types/rpg'
import {
  computeBirthStarYear,
  DEFAULT_CALENDARS,
  DEFAULT_STAR_TIME,
  formatStarTimeBanner,
  formatStarTimeShort,
  getSeason,
  getTimeOfDay,
  normalizeStarTime,
} from '@/utils/starCalendar'

const props = defineProps<{
  open: boolean
  mode: 'view' | 'create'
  character: PlayerCharacter | null
  saving: boolean
}>()

const emit = defineEmits<{
  close: []
  create: [
    payload: {
      age: number
      starting_star_time: StarTime
      visibility_profile: VisibilityProfile
    },
  ]
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)

const formAge = ref<number>(20)
const formStartTime = reactive<StarTime>({ ...DEFAULT_STAR_TIME })
const formVisibility = reactive<VisibilityProfile>({
  race: '人類',
  gender: '未指定',
  body_type: '一般體型',
  appearance_template: 'ordinary',
  appearance_notes: '一般長相',
  visible_equipment: [],
})

let pressedOutside = false

const previewStartBanner = computed(() =>
  formatStarTimeBanner(formStartTime, DEFAULT_CALENDARS[1]),
)

const previewBirthYear = computed(() =>
  computeBirthStarYear(formStartTime.year || DEFAULT_STAR_TIME.year, formAge.value || 1),
)

const isSuspected = (field: string, value: string): boolean => {
  const map = props.character?.suspected_fields
  if (!map || !Array.isArray(map[field])) return false
  return map[field].includes(value)
}

function syncFromProps(): void {
  if (props.mode === 'create') {
    formAge.value = 20
    Object.assign(formStartTime, DEFAULT_STAR_TIME)
    formVisibility.race = '人類'
    formVisibility.gender = '未指定'
    formVisibility.body_type = '一般體型'
    formVisibility.appearance_template = 'ordinary'
    formVisibility.appearance_notes = '一般長相'
    formVisibility.visible_equipment = []
  }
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
  const found = APPEARANCE_TEMPLATES.find((t) => t.key === formVisibility.appearance_template)
  formVisibility.appearance_notes = found?.notes ?? '一般長相'
}

function handleSubmit(): void {
  if (props.mode !== 'create') {
    emit('close')
    return
  }
  const normalized = normalizeStarTime(formStartTime)
  const safeAge = Math.max(1, Math.floor(Number(formAge.value) || 1))
  const tpl = APPEARANCE_TEMPLATES.find((t) => t.key === formVisibility.appearance_template)

  emit('create', {
    age: safeAge,
    starting_star_time: normalized,
    visibility_profile: {
      race: formVisibility.race,
      gender: formVisibility.gender || '未指定',
      body_type: formVisibility.body_type || '一般體型',
      appearance_template: formVisibility.appearance_template || 'ordinary',
      appearance_notes: tpl?.notes ?? '一般長相',
      visible_equipment: [...formVisibility.visible_equipment],
    },
  })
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
  () => props.open,
  (isOpen) => {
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
    syncFromProps()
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
          <h1 id="character-dialog-title" class="dialog-title">✨ 建立新冒險角色（開局：無名旅人）</h1>
          <p class="dialog-subtitle">
            姓名、職業與能力皆不可手填——由故事對話自然寫出；創角僅需設定起始星歷、年齡與第一眼公開外觀，建立後唯讀鎖定。
          </p>
        </div>
        <button type="button" class="btn-close-icon" aria-label="關閉視窗" @click="requestClose">✕</button>
      </header>

      <div class="dialog-body">
        <div class="locked-name-banner">
          <span>🪪 開局預設身分：<strong>無名旅人</strong>（在故事中自報姓名後才會寫入身分卡與 NPC 認知）</span>
        </div>

        <!-- Mandatory Starting Star Time & Unlimited Age -->
        <fieldset class="card-fieldset is-timeline">
          <legend>📅 創角必選：起始星歷時間與角色年齡（定案後唯讀鎖定）</legend>

          <div class="timeline-grid">
            <div class="field-group">
              <label for="start-year">起始星歷年份</label>
              <input id="start-year" v-model.number="formStartTime.year" type="number" min="1" max="999999" required class="field-input" />
            </div>
            <div class="field-group">
              <label for="start-month">月（1–12）</label>
              <input id="start-month" v-model.number="formStartTime.month" type="number" min="1" max="12" required class="field-input" />
            </div>
            <div class="field-group">
              <label for="start-day">日（1–30）</label>
              <input id="start-day" v-model.number="formStartTime.day" type="number" min="1" max="30" required class="field-input" />
            </div>
            <div class="field-group">
              <label for="start-hour">時（0–23）</label>
              <input id="start-hour" v-model.number="formStartTime.hour" type="number" min="0" max="23" required class="field-input" />
            </div>
            <div class="field-group">
              <label for="start-minute">分（0–59）</label>
              <input id="start-minute" v-model.number="formStartTime.minute" type="number" min="0" max="59" required class="field-input" />
            </div>
            <div class="field-group">
              <label for="char-age">角色年齡（不限上限）</label>
              <input id="char-age" v-model.number="formAge" type="number" min="1" required class="field-input" />
            </div>
          </div>

          <div class="timeline-preview">
            <span>📅 起始時刻：<strong>{{ previewStartBanner }}</strong>（{{ getTimeOfDay(formStartTime.hour) }} · {{ getSeason(formStartTime.month) }}季）</span>
            <span>🕰️ 系統反推出生星歷：<strong>星歷 {{ previewBirthYear }} 年</strong>（真實年齡對 NPC 隱藏，僅供旁觀猜測）</span>
          </div>
        </fieldset>

        <!-- Whitelisted First-Impression Appearance -->
        <fieldset class="card-fieldset is-public">
          <legend>👁️ 公開外觀白名單範本（NPC 第一眼肉眼可見，預設一般長相）</legend>

          <div class="two-col">
            <div class="field-group">
              <label for="char-appearance-tpl">外貌風格</label>
              <select
                id="char-appearance-tpl"
                v-model="formVisibility.appearance_template"
                class="field-input"
                @change="handleTemplateChange"
              >
                <option v-for="tpl in APPEARANCE_TEMPLATES" :key="tpl.key" :value="tpl.key">
                  {{ tpl.label }}
                </option>
              </select>
            </div>

            <div class="field-group">
              <label for="char-race">種族</label>
              <select id="char-race" v-model="formVisibility.race" class="field-input">
                <option v-for="r in RACE_WHITELIST" :key="r" :value="r">{{ r }}</option>
              </select>
            </div>
          </div>

          <div class="two-col">
            <div class="field-group">
              <label for="char-gender">外顯性別</label>
              <select id="char-gender" v-model="formVisibility.gender" class="field-input">
                <option v-for="g in GENDER_WHITELIST" :key="g" :value="g">{{ g }}</option>
              </select>
            </div>

            <div class="field-group">
              <label for="char-body-type">體形</label>
              <select id="char-body-type" v-model="formVisibility.body_type" class="field-input">
                <option v-for="b in BODY_TYPE_WHITELIST" :key="b" :value="b">{{ b }}</option>
              </select>
            </div>
          </div>

          <div class="field-group">
            <span class="field-label-text">外顯初始行裝（最多 5 項，NPC 肉眼可見）</span>
            <div class="equip-grid">
              <button
                v-for="eq in VISIBLE_EQUIPMENT_WHITELIST"
                :key="eq"
                type="button"
                class="equip-chip"
                :class="{ selected: formVisibility.visible_equipment.includes(eq) }"
                @click="toggleEquipment(eq)"
              >
                {{ formVisibility.visible_equipment.includes(eq) ? '✓ ' : '+ ' }}{{ eq }}
              </button>
            </div>
          </div>
        </fieldset>
      </div>

      <footer class="dialog-foot">
        <button type="button" class="btn-cancel" @click="requestClose">取消</button>
        <button type="submit" class="btn-save" :disabled="saving">
          {{ saving ? '建立中…' : '鎖定創角並啟用' }}
        </button>
      </footer>
    </form>

    <!-- VIEW MODE: 100% Read-Only Character Sheet & Append-Only Star Calendar History -->
    <div v-else class="dialog-form">
      <header class="dialog-head">
        <div>
          <h1 id="character-dialog-title" class="dialog-title">
            🪪 玩家身份卡（唯讀・純故事驅動）
          </h1>
          <p class="dialog-subtitle">
            身份卡採只增不刪原則，所有能力、稱號與名字皆隨冒險對話寫入並壓上星歷時間，無法手動修改。
          </p>
        </div>
        <button type="button" class="btn-close-icon" aria-label="關閉視窗" @click="requestClose">✕</button>
      </header>

      <div v-if="character" class="dialog-body">
        <section class="card-fieldset is-timeline">
          <div class="ro-title-row">
            <strong class="ro-name">{{ character.name }}</strong>
            <span class="ro-lock-badge">🔒 唯讀鎖定</span>
          </div>
          <div class="ro-meta-grid">
            <div class="ro-stat">
              <span class="ro-stat-label">當前星歷時間</span>
              <strong>{{ formatStarTimeShort(character.current_star_time) }}</strong>
            </div>
            <div class="ro-stat">
              <span class="ro-stat-label">起始星歷時間</span>
              <strong>{{ formatStarTimeShort(character.starting_star_time) }}</strong>
            </div>
            <div class="ro-stat">
              <span class="ro-stat-label">當前年齡 / 出生星歷</span>
              <strong>{{ character.age ?? 20 }} 歲（星歷 {{ character.birth_star_year ?? 1080 }} 年生）</strong>
            </div>
          </div>
        </section>

        <section class="card-fieldset is-public">
          <h2 class="ro-section-heading">👁️ 公開外觀（NPC 第一眼可見）</h2>
          <p class="ro-appearance-line">
            {{ character.visibility_profile.race || '人類' }}
            <template v-if="character.visibility_profile.gender && character.visibility_profile.gender !== '未指定'">
              · {{ character.visibility_profile.gender }}
            </template>
            <template v-if="character.visibility_profile.body_type">
              · {{ character.visibility_profile.body_type }}
            </template>
            · {{ character.visibility_profile.appearance_notes || '一般長相' }}
          </p>
          <div v-if="character.visibility_profile.visible_equipment.length" class="tag-list">
            <span v-for="eq in character.visibility_profile.visible_equipment" :key="eq" class="tag-chip is-public">
              {{ eq }}
            </span>
          </div>
        </section>

        <section class="card-fieldset">
          <h2 class="ro-section-heading">📜 故事累積身份卡（只增不刪・矛盾標記懷疑）</h2>

          <div class="ro-card-groups">
            <div class="ro-group">
              <span class="ro-group-label">身分與出身</span>
              <div class="tag-list">
                <span
                  v-for="item in character.identity_card.origins"
                  :key="`o-${item}`"
                  class="tag-chip"
                  :class="{ 'is-suspected': isSuspected('origins', item) }"
                >
                  {{ item }}
                  <em v-if="isSuspected('origins', item)" class="suspected-badge">懷疑</em>
                </span>
                <span v-if="!character.identity_card.origins.length" class="ro-empty">無</span>
              </div>
            </div>

            <div class="ro-group">
              <span class="ro-group-label">稱號與名號</span>
              <div class="tag-list">
                <span
                  v-for="item in character.identity_card.titles"
                  :key="`t-${item}`"
                  class="tag-chip"
                  :class="{ 'is-suspected': isSuspected('titles', item) || isSuspected('name', item) }"
                >
                  {{ item }}
                  <em v-if="isSuspected('titles', item) || isSuspected('name', item)" class="suspected-badge">懷疑</em>
                </span>
                <span v-if="!character.identity_card.titles.length" class="ro-empty">尚未於故事中顯露名號</span>
              </div>
            </div>

            <div class="ro-group">
              <span class="ro-group-label">武技與魔法</span>
              <div class="tag-list">
                <span
                  v-for="item in character.identity_card.skills"
                  :key="`s-${item}`"
                  class="tag-chip"
                  :class="{ 'is-suspected': isSuspected('skills', item) }"
                >
                  {{ item }}
                  <em v-if="isSuspected('skills', item)" class="suspected-badge">懷疑</em>
                </span>
                <span v-if="!character.identity_card.skills.length" class="ro-empty">尚未在故事中展現能力</span>
              </div>
            </div>

            <div class="ro-group">
              <span class="ro-group-label">被動特質</span>
              <div class="tag-list">
                <span
                  v-for="item in character.identity_card.passives"
                  :key="`p-${item}`"
                  class="tag-chip"
                  :class="{ 'is-suspected': isSuspected('passives', item) }"
                >
                  {{ item }}
                  <em v-if="isSuspected('passives', item)" class="suspected-badge">懷疑</em>
                </span>
                <span v-if="!character.identity_card.passives.length" class="ro-empty">無</span>
              </div>
            </div>

            <div class="ro-group">
              <span class="ro-group-label">隨身行囊</span>
              <div class="tag-list">
                <span
                  v-for="item in character.identity_card.items"
                  :key="`i-${item}`"
                  class="tag-chip"
                  :class="{ 'is-suspected': isSuspected('items', item) }"
                >
                  {{ item }}
                </span>
                <span v-if="!character.identity_card.items.length" class="ro-empty">無</span>
              </div>
            </div>
          </div>

          <div v-if="character.card_history?.length" class="ro-history-box">
            <span class="ro-group-label">🕰️ 星歷異動軌跡（Append-Only）</span>
            <ul class="ro-history-list">
              <li
                v-for="entry in character.card_history"
                :key="entry.id"
                class="ro-history-item"
                :class="{ 'is-suspected': entry.suspected }"
              >
                <time class="ro-hist-time">{{ formatStarTimeShort(entry.star_time) }}</time>
                <span class="ro-hist-field">{{ entry.field }}</span>
                <span class="ro-hist-val">{{ entry.value }}</span>
                <span v-if="entry.suspected" class="suspected-badge">懷疑／未確認</span>
              </li>
            </ul>
          </div>
        </section>
      </div>

      <footer class="dialog-foot">
        <button type="button" class="btn-save" @click="requestClose">關閉</button>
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
  overflow: hidden;
  overscroll-behavior: contain;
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

.card-fieldset {
  margin: 0;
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

.card-fieldset legend {
  padding: 0 0.45rem;
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--accent-gold);
}

.card-fieldset.is-public legend {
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

.two-col {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: 0.75rem;
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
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

.ro-section-heading {
  margin: 0;
  font-size: 0.86rem;
  color: var(--accent-gold);
}

.ro-appearance-line {
  margin: 0;
  font-size: 0.88rem;
}

.ro-card-groups {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.ro-group {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.ro-group-label {
  font-size: 0.76rem;
  color: var(--text-muted);
  font-weight: 600;
}

.ro-empty {
  font-size: 0.78rem;
  color: rgba(255, 255, 255, 0.42);
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.22rem 0.6rem;
  border-radius: 999px;
  font-size: 0.78rem;
  background: rgba(214, 168, 86, 0.16);
  border: 1px solid rgba(214, 168, 86, 0.42);
  color: #f6e7c7;
}

.tag-chip.is-public {
  background: rgba(76, 201, 240, 0.14);
  border-color: rgba(76, 201, 240, 0.42);
  color: #cff2ff;
}

.tag-chip.is-suspected,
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
  padding: 0.55rem 1.05rem;
  border-radius: 0.6rem;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: transparent;
  color: var(--text-muted);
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

.btn-save:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
