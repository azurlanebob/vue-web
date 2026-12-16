<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { CardEntry, PlayerCharacter } from '@/types/rpg'

const props = defineProps<{
  open: boolean
  character: PlayerCharacter | null
}>()

const emit = defineEmits<{
  close: []
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)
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

function formatRecordedAt(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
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
  if (entry.recorded_at) parts.push(`記錄時間：${formatRecordedAt(entry.recorded_at)}`)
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
  () => props.open,
  (isOpen) => {
    const dialog = dialogRef.value
    if (!dialog) return
    if (isOpen) {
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
    <div class="dialog-form">
      <header class="dialog-head">
        <div>
          <h1 id="character-dialog-title" class="dialog-title">
            🪪 冒險者身份卡詳情（唯讀・故事時間軸）
          </h1>
          <p class="dialog-subtitle">
            所有名稱、能力、裝備與轉職紀錄皆由對話故事自然寫入，系統採只增不刪原則保留完整履歷。
          </p>
        </div>
        <button type="button" class="btn-close-icon" aria-label="關閉視窗" @click="requestClose">✕</button>
      </header>

      <div v-if="character" class="dialog-body">
        <div class="readonly-banner">
          <span>🔒 此身份卡全面鎖死唯讀；灰色虛線項代表說詞矛盾或尚待證實的「懷疑」設定，劃線項代表「過往」經歷。</span>
        </div>

        <!-- Public Visibility Profile -->
        <section class="card-fieldset is-public">
          <h2 class="section-legend is-public">👁️ 公開外觀（在場 NPC 肉眼直接可見，不含未知姓名）</h2>

          <div class="meta-grid">
            <div class="meta-box">
              <span class="meta-label">當前名稱快照</span>
              <strong>{{ character.name }}</strong>
            </div>
            <div class="meta-box">
              <span class="meta-label">種族</span>
              <strong>{{ character.visibility_profile.race || '人類' }}</strong>
            </div>
            <div class="meta-box">
              <span class="meta-label">體形</span>
              <strong>{{ character.visibility_profile.body_type || '未特別著墨' }}</strong>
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
                <div v-if="entry.recorded_at || entry.note" class="entry-sub">
                  <time v-if="entry.recorded_at">{{ formatRecordedAt(entry.recorded_at) }}</time>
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
                <div v-if="entry.recorded_at || entry.note" class="entry-sub">
                  <time v-if="entry.recorded_at">{{ formatRecordedAt(entry.recorded_at) }}</time>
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
  font-size: 1.14rem;
  color: var(--accent-gold);
}

.dialog-subtitle {
  margin: 0.2rem 0 0;
  font-size: 0.8rem;
  color: var(--text-muted);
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

.section-legend {
  margin: 0;
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--accent-gold);
}

.section-legend.is-public {
  color: var(--accent-arcane);
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  gap: 0.65rem;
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

.dialog-foot {
  display: flex;
  justify-content: flex-end;
  padding: 0.95rem 1.35rem;
  border-top: 1px solid rgba(214, 168, 86, 0.24);
  background: rgba(14, 11, 20, 0.92);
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
