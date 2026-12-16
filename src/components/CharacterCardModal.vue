<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  BODY_TYPE_SUGGESTIONS,
  IDENTITY_TEMPLATES,
  RACE_SUGGESTIONS,
  TAG_INSPIRATIONS,
  type IdentityCard,
  type IdentityTemplate,
  type PlayerCharacter,
  type VisibilityProfile,
} from '@/types/rpg'

const props = defineProps<{
  open: boolean
  mode: 'edit' | 'create'
  character: PlayerCharacter | null
  saving: boolean
  defaultName: string
}>()

const emit = defineEmits<{
  close: []
  save: [
    payload: {
      name: string
      visibility_profile: VisibilityProfile
      identity_card: IdentityCard
    },
  ]
}>()

const dialogRef = ref<HTMLDialogElement | null>(null)
const nameInputRef = ref<HTMLInputElement | null>(null)

const formName = ref('')
const formVisibility = reactive<VisibilityProfile>({
  race: '人類',
  body_type: '',
  appearance_notes: '',
  visible_equipment: [],
})
const formCard = reactive<IdentityCard>({
  origins: ['旅人'],
  titles: [],
  skills: [],
  passives: [],
  items: [],
  backstory: '',
})

type TagFieldKey = 'visible_equipment' | 'origins' | 'titles' | 'skills' | 'passives' | 'items'

const tagDrafts = reactive<Record<TagFieldKey, string>>({
  visible_equipment: '',
  origins: '',
  titles: '',
  skills: '',
  passives: '',
  items: '',
})

const CARD_SECTIONS: {
  key: Exclude<TagFieldKey, 'visible_equipment'>
  label: string
  hint: string
  placeholder: string
}[] = [
  {
    key: 'origins',
    label: '1. 身分與出身',
    hint: '不限單一職業，可自由混搭多重身份（例如：流亡鐵匠 + 聖殿見習生）',
    placeholder: '輸入身分或出身後按 Enter…',
  },
  {
    key: 'titles',
    label: '稱號與外號',
    hint: '旅途中獲得的頭銜或別人對你的稱呼',
    placeholder: '例如：持光鍛造師、港邊的新客…',
  },
  {
    key: 'skills',
    label: '2. 武技與魔法（主動能力）',
    hint: '聖光、打鐵、劍術、魔法可同時並存',
    placeholder: '輸入主動技能後按 Enter…',
  },
  {
    key: 'passives',
    label: '3. 被動特質與弱點',
    hint: '體質、習慣或弱點最容易讓 NPC 在對話中接梗',
    placeholder: '例如：酒量極差、雙手佈滿鍛造繭…',
  },
  {
    key: 'items',
    label: '4. 隨身行囊（非外顯物品）',
    hint: '收在懷中或行囊裡的秘密物件（NPC 肉眼看不到）',
    placeholder: '輸入隨身物品後按 Enter…',
  },
]

let lastCompositionEndAt: number | null = null
let pressedOutside = false

function syncFromProps(): void {
  if (props.mode === 'create' || !props.character) {
    formName.value = props.mode === 'create' ? '' : props.defaultName || '無名旅人'
    formVisibility.race = '人類'
    formVisibility.body_type = ''
    formVisibility.appearance_notes = ''
    formVisibility.visible_equipment = []
    formCard.origins = ['旅人']
    formCard.titles = []
    formCard.skills = []
    formCard.passives = []
    formCard.items = []
    formCard.backstory = ''
  } else {
    formName.value = props.character.name
    formVisibility.race = props.character.visibility_profile.race || '人類'
    formVisibility.body_type = props.character.visibility_profile.body_type || ''
    formVisibility.appearance_notes = props.character.visibility_profile.appearance_notes || ''
    formVisibility.visible_equipment = [...props.character.visibility_profile.visible_equipment]
    formCard.origins = [...props.character.identity_card.origins]
    formCard.titles = [...props.character.identity_card.titles]
    formCard.skills = [...props.character.identity_card.skills]
    formCard.passives = [...props.character.identity_card.passives]
    formCard.items = [...props.character.identity_card.items]
    formCard.backstory = props.character.identity_card.backstory || ''
  }

  for (const key of Object.keys(tagDrafts) as TagFieldKey[]) {
    tagDrafts[key] = ''
  }
}

function getTagList(key: TagFieldKey): string[] {
  if (key === 'visible_equipment') return formVisibility.visible_equipment
  return formCard[key]
}

function addTag(key: TagFieldKey, raw?: string): void {
  const val = (raw ?? tagDrafts[key]).trim()
  if (!val) return
  const list = getTagList(key)
  if (!list.includes(val)) {
    list.push(val)
  }
  if (raw === undefined) {
    tagDrafts[key] = ''
  }
}

function removeTag(key: TagFieldKey, idx: number): void {
  getTagList(key).splice(idx, 1)
}

function handleTagCompositionEnd(event: CompositionEvent): void {
  lastCompositionEndAt = event.timeStamp
}

function handleTagKeydown(event: KeyboardEvent, key: TagFieldKey): void {
  if (event.key !== 'Enter') return
  event.preventDefault()
  if (event.isComposing || event.keyCode === 229) return
  if (lastCompositionEndAt !== null && Math.abs(event.timeStamp - lastCompositionEndAt) < 50) return
  addTag(key)
}

function applyTemplate(tpl: IdentityTemplate): void {
  if (!formName.value.trim()) {
    formName.value = props.defaultName || '無名旅人'
  }
  formVisibility.race = tpl.visibility_profile.race
  formVisibility.body_type = tpl.visibility_profile.body_type
  formVisibility.appearance_notes = tpl.visibility_profile.appearance_notes
  formVisibility.visible_equipment = [...tpl.visibility_profile.visible_equipment]
  formCard.origins = [...tpl.identity_card.origins]
  formCard.titles = [...tpl.identity_card.titles]
  formCard.skills = [...tpl.identity_card.skills]
  formCard.passives = [...tpl.identity_card.passives]
  formCard.items = [...tpl.identity_card.items]
  formCard.backstory = tpl.identity_card.backstory
}

function handleSubmit(): void {
  const finalName = formName.value.trim() || props.defaultName || '無名旅人'
  emit('save', {
    name: finalName,
    visibility_profile: {
      race: formVisibility.race.trim() || '人類',
      body_type: formVisibility.body_type.trim(),
      appearance_notes: formVisibility.appearance_notes.trim(),
      visible_equipment: [...formVisibility.visible_equipment],
    },
    identity_card: {
      origins: [...formCard.origins],
      titles: [...formCard.titles],
      skills: [...formCard.skills],
      passives: [...formCard.passives],
      items: [...formCard.items],
      backstory: formCard.backstory.trim(),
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
      nameInputRef.value?.focus()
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
    <form class="dialog-form" @submit.prevent="handleSubmit">
      <header class="dialog-head">
        <div>
          <h1 id="character-dialog-title" class="dialog-title">
            {{ mode === 'create' ? '✨ 建立新冒險角色' : '🪪 編輯玩家身份卡' }}
          </h1>
          <p class="dialog-subtitle">
            不強制職業限制——自由混搭能力與背景，並在故事對話中逐步讓 NPC 認識你。
          </p>
        </div>
        <button type="button" class="btn-close-icon" aria-label="關閉視窗" @click="requestClose">✕</button>
      </header>

      <div class="dialog-body">
        <!-- Static Inspiration Templates -->
        <section class="template-strip" aria-label="靈感範本">
          <div class="section-label-row">
            <span class="section-badge">✨ 一鍵靈感範本（靜態詞庫・不限混搭）</span>
          </div>
          <div class="template-grid">
            <button
              v-for="tpl in IDENTITY_TEMPLATES"
              :key="tpl.id"
              type="button"
              class="template-card"
              @click="applyTemplate(tpl)"
            >
              <strong>{{ tpl.label }}</strong>
              <span>{{ tpl.subtitle }}</span>
            </button>
          </div>
        </section>

        <!-- Public Visibility Profile -->
        <fieldset class="card-fieldset is-public">
          <legend>👁️ 公開外觀設定（在場 NPC 肉眼直接可見）</legend>

          <div class="two-col">
            <div class="field-group">
              <label for="char-name">角色名稱 <span aria-hidden="true">*</span></label>
              <input
                id="char-name"
                ref="nameInputRef"
                v-model="formName"
                name="character_name"
                type="text"
                maxlength="64"
                required
                class="field-input"
                placeholder="例如：亞瑟、白銀鍛造師・卡爾"
              />
            </div>

            <div class="field-group">
              <label for="char-race">種族（可選建議或自填）</label>
              <input
                id="char-race"
                v-model="formVisibility.race"
                name="race"
                type="text"
                list="race-suggestions"
                maxlength="64"
                class="field-input"
                placeholder="例如：人類、精靈、星詠混血"
              />
              <datalist id="race-suggestions">
                <option v-for="r in RACE_SUGGESTIONS" :key="r" :value="r" />
              </datalist>
            </div>
          </div>

          <div class="two-col">
            <div class="field-group">
              <label for="char-body-type">體形</label>
              <input
                id="char-body-type"
                v-model="formVisibility.body_type"
                name="body_type"
                type="text"
                list="body-type-suggestions"
                maxlength="64"
                class="field-input"
                placeholder="例如：高大結實、修長、嬌小靈巧"
              />
              <datalist id="body-type-suggestions">
                <option v-for="b in BODY_TYPE_SUGGESTIONS" :key="b" :value="b" />
              </datalist>
            </div>

            <div class="field-group">
              <label for="char-appearance">外觀描述</label>
              <input
                id="char-appearance"
                v-model="formVisibility.appearance_notes"
                name="appearance_notes"
                type="text"
                maxlength="300"
                class="field-input"
                placeholder="例如：披著沾有海鹽味的舊斗篷、左手戴護腕"
              />
            </div>
          </div>

          <div class="field-group">
            <label for="tag-input-visible_equipment">外顯裝備／持物（NPC 一眼看見的武器或穿戴）</label>
            <div class="tag-input-row">
              <input
                id="tag-input-visible_equipment"
                v-model="tagDrafts.visible_equipment"
                type="text"
                maxlength="64"
                class="field-input"
                placeholder="輸入外顯裝備後按 Enter…"
                @compositionend="handleTagCompositionEnd"
                @keydown="handleTagKeydown($event, 'visible_equipment')"
              />
              <button type="button" class="btn-add-tag" @click="addTag('visible_equipment')">加入</button>
            </div>
            <div v-if="formVisibility.visible_equipment.length" class="tag-list">
              <span v-for="(tag, idx) in formVisibility.visible_equipment" :key="tag" class="tag-chip is-public">
                {{ tag }}
                <button type="button" class="tag-remove" :aria-label="`移除 ${tag}`" @click="removeTag('visible_equipment', idx)">×</button>
              </span>
            </div>
            <div class="suggestion-row">
              <span class="suggestion-label">靈感：</span>
              <button
                v-for="sug in TAG_INSPIRATIONS.visible_equipment"
                :key="sug"
                type="button"
                class="suggestion-chip"
                @click="addTag('visible_equipment', sug)"
              >
                + {{ sug }}
              </button>
            </div>
          </div>
        </fieldset>

        <!-- Private 5-Category Identity Card -->
        <fieldset class="card-fieldset is-private">
          <legend>🔒 身份卡 5 大分類（隱藏設定・須親口告知或轉述後 NPC 才知曉）</legend>

          <div v-for="sec in CARD_SECTIONS" :key="sec.key" class="field-group">
            <label :for="`tag-input-${sec.key}`">{{ sec.label }}</label>
            <span class="field-hint">{{ sec.hint }}</span>
            <div class="tag-input-row">
              <input
                :id="`tag-input-${sec.key}`"
                v-model="tagDrafts[sec.key]"
                type="text"
                maxlength="64"
                class="field-input"
                :placeholder="sec.placeholder"
                @compositionend="handleTagCompositionEnd"
                @keydown="handleTagKeydown($event, sec.key)"
              />
              <button type="button" class="btn-add-tag" @click="addTag(sec.key)">加入</button>
            </div>
            <div v-if="formCard[sec.key].length" class="tag-list">
              <span v-for="(tag, idx) in formCard[sec.key]" :key="tag" class="tag-chip">
                {{ tag }}
                <button type="button" class="tag-remove" :aria-label="`移除 ${tag}`" @click="removeTag(sec.key, idx)">×</button>
              </span>
            </div>
            <div class="suggestion-row">
              <span class="suggestion-label">推薦：</span>
              <button
                v-for="sug in TAG_INSPIRATIONS[sec.key]"
                :key="sug"
                type="button"
                class="suggestion-chip"
                @click="addTag(sec.key, sug)"
              >
                + {{ sug }}
              </button>
            </div>
          </div>

          <div class="field-group">
            <label for="char-backstory">5. 旅人小傳（1～2 句自由故事）</label>
            <textarea
              id="char-backstory"
              v-model="formCard.backstory"
              name="backstory"
              rows="2"
              maxlength="1000"
              class="field-input field-textarea"
              placeholder="寫下你的來歷、目標，或是刻意隱瞞的過去…"
            ></textarea>
          </div>
        </fieldset>
      </div>

      <footer class="dialog-foot">
        <button type="button" class="btn-cancel" @click="requestClose">取消</button>
        <button type="submit" class="btn-save" :disabled="saving">
          {{ saving ? '儲存中…' : mode === 'create' ? '建立並啟用角色' : '儲存身份卡' }}
        </button>
      </footer>
    </form>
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
  font-size: 1.18rem;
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
  gap: 1.05rem;
}

.template-strip {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.section-badge {
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--accent-gold);
}

.template-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(11.5rem, 1fr));
  gap: 0.55rem;
}

.template-card {
  text-align: left;
  padding: 0.6rem 0.75rem;
  border-radius: 0.65rem;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: rgba(214, 168, 86, 0.07);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  transition: border-color 0.2s, background 0.2s;
}

.template-card:hover {
  border-color: var(--accent-gold);
  background: rgba(214, 168, 86, 0.15);
}

.template-card strong {
  font-size: 0.82rem;
  color: var(--text-parchment);
}

.template-card span {
  font-size: 0.72rem;
  color: var(--text-muted);
  line-height: 1.35;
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

.card-fieldset legend {
  padding: 0 0.45rem;
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--accent-gold);
}

.card-fieldset.is-public legend {
  color: var(--accent-arcane);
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

.field-group label {
  font-size: 0.82rem;
  font-weight: 600;
  color: var(--text-parchment);
}

.field-hint {
  font-size: 0.73rem;
  color: var(--text-muted);
}

.field-input {
  width: 100%;
  padding: 0.52rem 0.72rem;
  min-height: 2.5rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(214, 168, 86, 0.3);
  background: rgba(10, 8, 14, 0.92);
  font-size: 0.9rem;
}

.field-textarea {
  resize: vertical;
  min-height: 4rem;
}

.tag-input-row {
  display: flex;
  gap: 0.45rem;
}

.btn-add-tag {
  padding: 0 0.85rem;
  border-radius: 0.55rem;
  border: 1px solid var(--border-gold);
  background: rgba(214, 168, 86, 0.16);
  color: var(--text-parchment);
  font-size: 0.82rem;
  cursor: pointer;
  flex-shrink: 0;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.15rem;
}

.tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.22rem 0.58rem;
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

.tag-remove {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 0 0.15rem;
  font-size: 0.9rem;
  line-height: 1;
  opacity: 0.8;
}

.tag-remove:hover {
  opacity: 1;
}

.suggestion-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.32rem;
}

.suggestion-label {
  font-size: 0.72rem;
  color: var(--text-muted);
}

.suggestion-chip {
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  border: 1px dashed rgba(214, 168, 86, 0.35);
  background: transparent;
  color: var(--text-muted);
  font-size: 0.72rem;
  cursor: pointer;
}

.suggestion-chip:hover {
  color: var(--text-parchment);
  border-color: var(--accent-gold);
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
