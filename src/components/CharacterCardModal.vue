<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  APPEARANCE_TEMPLATES,
  BODY_TYPE_WHITELIST,
  GENDER_WHITELIST,
  getRaceProfile,
  RACE_PROFILES,
  VISIBLE_EQUIPMENT_WHITELIST,
  type CardEntry,
  type CreationTimePeriod,
  type PlayerCharacter,
  type StarTime,
  type VisibilityProfile,
} from '@/types/rpg'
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
}>()

const emit = defineEmits<{
  close: []
  create: [
    payload: {
      age: number
      time_period: CreationTimePeriod
      starting_star_time: StarTime
      visibility_profile: VisibilityProfile
    },
  ]
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)

const formAge = ref<number>(20)
const formStartPeriod = ref<CreationTimePeriod>('morning')
const formStartTime = reactive<StarTime>({
  ...DEFAULT_STAR_TIME,
  hour: 8,
  minute: 0,
})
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

let pressedOutside = false

const CARD_SECTIONS: {
  key: 'names' | 'origins' | 'titles' | 'skills' | 'passives' | 'items'
  label: string
  emptyText: string
}[] = [
  { key: 'names', label: '已知稱呼（對話報出之姓名）', emptyText: '尚未對世界任何人報出姓名' },
  { key: 'origins', label: '1. 身分與出身', emptyText: '無' },
  { key: 'titles', label: '稱號與頭銜', emptyText: '尚未在故事中獲得稱號' },
  { key: 'skills', label: '2. 武技與魔法（主動能力）', emptyText: '尚未展現或習得明確能力' },
  { key: 'passives', label: '3. 被動特質與弱點', emptyText: '尚未揭露特殊體質或習慣' },
  { key: 'items', label: '4. 隨身行囊（非外顯物品）', emptyText: '行囊空空如也' },
]

const selectedPeriodOption = computed(() =>
  getCreationTimePeriodOption(formStartPeriod.value),
)

const selectedRaceProfile = computed(() => getRaceProfile(formVisibility.race))

const selectedAppearanceTemplate = computed(
  () =>
    APPEARANCE_TEMPLATES.find((t) => t.key === formVisibility.appearance_template) ??
    APPEARANCE_TEMPLATES[0]!,
)

const viewRaceProfile = computed(() =>
  getRaceProfile(props.character?.visibility_profile.race),
)

const previewStartBanner = computed(() =>
  formatStarTimePeriodBanner(formStartTime, formStartPeriod.value, DEFAULT_CALENDARS[1]),
)

const previewBirthYear = computed(() =>
  computeBirthStarYear(formStartTime.year || DEFAULT_STAR_TIME.year, formAge.value || 1),
)

function syncFromProps(): void {
  if (props.mode === 'create') {
    formAge.value = 20
    formStartPeriod.value = 'morning'
    Object.assign(formStartTime, {
      ...DEFAULT_STAR_TIME,
      hour: 8,
      minute: 0,
    })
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
  const periodOpt = getCreationTimePeriodOption(formStartPeriod.value)
  const normalized = normalizeStarTime({
    year: formStartTime.year,
    month: formStartTime.month,
    day: formStartTime.day,
    hour: periodOpt.hour,
    minute: periodOpt.minute,
  })
  const safeAge = Math.max(1, Math.floor(Number(formAge.value) || 1))
  const tpl = APPEARANCE_TEMPLATES.find((t) => t.key === formVisibility.appearance_template)

  emit('create', {
    age: safeAge,
    time_period: formStartPeriod.value,
    starting_star_time: normalized,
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
    return formatStarTimeShort(entry.recorded_star_time)
  }
  if (!entry.recorded_at) return ''
  const d = new Date(entry.recorded_at)
  if (Number.isNaN(d.getTime())) return entry.recorded_at
  return d.toLocaleString('zh-TW', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

function entryTooltip(entry: CardEntry): string {
  const parts: string[] = []
  if (entry.status === 'suspected') parts.push('疑似／待證實')
  if (entry.status === 'historical') parts.push('過往紀錄')
  const t = formatEntryTime(entry)
  if (t) parts.push(`記錄時間：${t}`)
  if (entry.note) parts.push(`脈絡：${entry.note}`)
  return parts.join(' ｜ ')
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
  () => [props.open, props.mode],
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
          <h1 id="character-dialog-title" class="dialog-title">✨ 建立新冒險角色（開局：無名旅人）</h1>
          <p class="dialog-subtitle">
            姓名、職業與能力皆不可手填——由故事對話自然寫出；創角僅需設定起始星歷日期與時段、年齡與第一眼公開外觀，建立後將隨冒險歷程保存。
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
          <legend>📅 創角必選：起始星歷時間與角色年齡</legend>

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
              <label for="start-period">時段</label>
              <select id="start-period" v-model="formStartPeriod" class="field-input">
                <option v-for="p in CREATION_TIME_PERIODS" :key="p.key" :value="p.key">
                  {{ p.label }}
                </option>
              </select>
            </div>
            <div class="field-group">
              <label for="char-age">角色年齡（不限上限）</label>
              <input id="char-age" v-model.number="formAge" type="number" min="1" required class="field-input" />
            </div>
          </div>

          <div class="timeline-preview">
            <span>📅 起始時刻：<strong>{{ previewStartBanner }}</strong>（{{ selectedPeriodOption.label }} · {{ getSeason(formStartTime.month) }}季）</span>
            <span>🕰️ 系統反推出生星歷：<strong>{{ formatStarYear(previewBirthYear) }}</strong>（真實年齡對 NPC 隱藏，僅供旁觀猜測）</span>
          </div>
        </fieldset>

        <!-- Whitelisted First-Impression Appearance -->
        <fieldset class="card-fieldset is-public">
          <legend>👁️ 公開外觀白名單範本（NPC 第一眼肉眼可見，預設一般長相）</legend>

          <div class="field-group">
            <span id="char-race-label" class="field-label-text">種族（點擊檢視外觀特徵與血脈說明）</span>
            <div class="race-grid" role="radiogroup" aria-labelledby="char-race-label">
              <button
                v-for="race in RACE_PROFILES"
                :key="race.name"
                type="button"
                role="radio"
                class="race-chip"
                :class="{ selected: formVisibility.race === race.name }"
                :aria-checked="formVisibility.race === race.name"
                @click="formVisibility.race = race.name"
              >
                {{ race.name }}
              </button>
            </div>
            <div class="race-info-card" aria-live="polite">
              <div class="race-info-head">
                <strong class="race-info-name">{{ selectedRaceProfile.name }}</strong>
                <span class="race-info-tag">{{ selectedRaceProfile.tagline }}</span>
              </div>
              <p class="race-info-row">
                <span class="race-info-label">肉眼特徵</span>
                <span>{{ selectedRaceProfile.visibleTraits }}</span>
              </p>
              <p class="race-info-row">
                <span class="race-info-label">血脈背景</span>
                <span>{{ selectedRaceProfile.loreHint }}</span>
              </p>
            </div>
          </div>

          <div class="three-col">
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
              <span class="field-hint">{{ selectedAppearanceTemplate.notes }}</span>
            </div>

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
          {{ saving ? '建立中…' : '建立角色並啟用' }}
        </button>
      </footer>
    </form>

    <!-- VIEW MODE: 100% Read-Only Character Sheet & Append-Only Story/Star Calendar Timeline -->
    <div v-else class="dialog-form">
      <header class="dialog-head">
        <div>
          <h1 id="character-dialog-title" class="dialog-title">
            🪪 冒險者身份卡詳情（唯讀・故事時間軸）
          </h1>
          <p class="dialog-subtitle">
            所有名稱、能力、裝備與轉職紀錄皆由對話故事自然寫入並壓上星歷時間，系統採只增不刪原則保留完整履歷。
          </p>
        </div>
        <button type="button" class="btn-close-icon" aria-label="關閉視窗" @click="requestClose">✕</button>
      </header>

      <div v-if="character" class="dialog-body">
        <div class="readonly-banner">
          <span>🔒 此身份卡全面鎖死唯讀；灰色虛線項代表說詞矛盾或尚待證實的「懷疑」設定，劃線項代表「過往」經歷。</span>
        </div>

        <!-- Star Calendar Timeline Meta -->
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
              <strong>{{ character.age ?? 20 }} 歲（{{ formatStarYear(character.birth_star_year ?? 1080) }}生）</strong>
            </div>
          </div>
        </section>

        <!-- Public Visibility Profile -->
        <section class="card-fieldset is-public">
          <h2 class="section-legend is-public">👁️ 公開外觀（在場 NPC 肉眼直接可見，不含未知姓名與真實年齡）</h2>

          <div class="meta-grid">
            <div class="meta-box" :title="viewRaceProfile.visibleTraits">
              <span class="meta-label">種族</span>
              <strong>{{ character.visibility_profile.race || '人類' }}</strong>
              <span class="meta-sub">{{ viewRaceProfile.tagline }}</span>
            </div>
            <div class="meta-box">
              <span class="meta-label">性別</span>
              <strong>{{ character.visibility_profile.gender || '未指定' }}</strong>
            </div>
            <div class="meta-box">
              <span class="meta-label">體形</span>
              <strong>{{ character.visibility_profile.body_type || '一般體型' }}</strong>
            </div>
          </div>

          <div class="field-group">
            <span class="meta-label">外觀特徵</span>
            <p class="readonly-text">{{ character.visibility_profile.appearance_notes || '一般長相' }}</p>
          </div>

          <div class="field-group">
            <span class="meta-label">外顯裝備／持物</span>
            <ul v-if="character.visibility_profile.visible_equipment.length" class="timeline-list">
              <li
                v-for="(entry, idx) in character.visibility_profile.visible_equipment"
                :key="`${entry.value}-${idx}`"
                class="timeline-item is-public"
                :class="`status-${entry.status}`"
                :title="entryTooltip(entry)"
              >
                <div class="entry-main">
                  <span class="entry-val">{{ entry.value }}</span>
                  <span v-if="entry.status === 'suspected'" class="status-pill is-suspected">疑似</span>
                  <span v-else-if="entry.status === 'historical'" class="status-pill is-historical">過往</span>
                </div>
                <div v-if="formatEntryTime(entry) || entry.note" class="entry-sub">
                  <time v-if="formatEntryTime(entry)">{{ formatEntryTime(entry) }}</time>
                  <span v-if="entry.note">{{ entry.note }}</span>
                </div>
              </li>
            </ul>
            <p v-else class="empty-hint">身上尚無顯眼裝備</p>
          </div>
        </section>

        <!-- Private 5-Category Identity Card + Names -->
        <section class="card-fieldset is-private">
          <h2 class="section-legend">🔒 隱藏設定與成長軌跡（只增不刪）</h2>

          <div v-for="sec in CARD_SECTIONS" :key="sec.key" class="field-group">
            <span class="meta-label">{{ sec.label }}</span>
            <ul v-if="character.identity_card[sec.key].length" class="timeline-list">
              <li
                v-for="(entry, idx) in character.identity_card[sec.key]"
                :key="`${entry.value}-${idx}`"
                class="timeline-item"
                :class="`status-${entry.status}`"
                :title="entryTooltip(entry)"
              >
                <div class="entry-main">
                  <span class="entry-val">{{ entry.value }}</span>
                  <span v-if="entry.status === 'suspected'" class="status-pill is-suspected">疑似</span>
                  <span v-else-if="entry.status === 'historical'" class="status-pill is-historical">過往</span>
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
            <span class="meta-label">5. 旅人小傳</span>
            <p class="readonly-text">{{ character.identity_card.backstory || '（旅途才剛展開，在酒館對話中慢慢寫下你的故事吧）' }}</p>
          </div>

          <div v-if="character.card_history?.length" class="ro-history-box">
            <span class="ro-group-label">🕰️ 星歷異動軌跡（永不抹除）</span>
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
        <button type="button" class="btn-save" @click="requestClose">關閉檢視</button>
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
  gap: 0.45rem;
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
</style>
