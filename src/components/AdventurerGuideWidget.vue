<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useLocale } from '@/composables/useLocale'
import {
  GUIDE_MESSAGES,
  PLAYER_HANDBOOK_URL,
  TAVERN_GUIDE_URL,
} from '@/i18n/guideMessages'

const { locale } = useLocale()
const messages = computed(() => GUIDE_MESSAGES[locale.value] ?? GUIDE_MESSAGES.en)

const isOpen = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const menuId = 'adventurer-guide-menu'

function toggleMenu(): void {
  isOpen.value = !isOpen.value
}

function closeMenu(): void {
  isOpen.value = false
}

function handleDocumentPointerDown(event: PointerEvent): void {
  if (!isOpen.value) return
  const target = event.target as Node | null
  if (rootRef.value && target && !rootRef.value.contains(target)) {
    closeMenu()
  }
}

function handleDocumentKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && isOpen.value) {
    closeMenu()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  document.addEventListener('keydown', handleDocumentKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleDocumentKeydown)
})
</script>

<template>
  <aside ref="rootRef" class="guide-dock" :aria-label="messages.menuTitle">
    <div
      v-if="isOpen"
      :id="menuId"
      class="guide-popover"
      role="menu"
      :aria-label="messages.menuTitle"
    >
      <div class="guide-popover-title">{{ messages.menuTitle }}</div>

      <a
        class="guide-link"
        role="menuitem"
        :href="TAVERN_GUIDE_URL"
        target="_blank"
        rel="noopener noreferrer"
        data-testid="guide-link-tavern"
        @click="closeMenu"
      >
        <span class="guide-link-icon" aria-hidden="true">🕯️</span>
        <span class="guide-link-body">
          <span class="guide-link-title">{{ messages.tavernGuideTitle }}</span>
          <span class="guide-link-desc">{{ messages.tavernGuideDesc }}</span>
        </span>
      </a>

      <a
        class="guide-link"
        role="menuitem"
        :href="PLAYER_HANDBOOK_URL"
        target="_blank"
        rel="noopener noreferrer"
        data-testid="guide-link-handbook"
        @click="closeMenu"
      >
        <span class="guide-link-icon" aria-hidden="true">📖</span>
        <span class="guide-link-body">
          <span class="guide-link-title">{{ messages.handbookTitle }}</span>
          <span class="guide-link-desc">{{ messages.handbookDesc }}</span>
        </span>
      </a>
    </div>

    <button
      type="button"
      class="guide-trigger"
      :aria-expanded="isOpen"
      :aria-controls="menuId"
      aria-haspopup="menu"
      :aria-label="messages.buttonAriaLabel"
      data-testid="adventurer-guide-trigger"
      @click="toggleMenu"
    >
      <svg
        class="guide-trigger-svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
      </svg>
      <span class="guide-trigger-label">{{ messages.buttonLabel }}</span>
    </button>
  </aside>
</template>

<style scoped>
.guide-dock {
  position: fixed;
  left: 14px;
  bottom: max(12px, env(safe-area-inset-bottom));
  z-index: 45;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.guide-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.24);
  background: rgba(16, 13, 22, 0.72);
  color: var(--text-muted);
  font-size: 0.76rem;
  letter-spacing: 0.02em;
  cursor: pointer;
  opacity: 0.74;
  backdrop-filter: blur(8px);
  transition:
    opacity 0.18s ease,
    border-color 0.18s ease,
    color 0.18s ease,
    background-color 0.18s ease;
}

.guide-trigger:hover,
.guide-trigger:focus-visible,
.guide-trigger[aria-expanded='true'] {
  opacity: 1;
  color: var(--text-parchment);
  border-color: var(--border-gold);
  background: rgba(24, 19, 31, 0.92);
}

.guide-trigger-svg {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
  color: var(--accent-gold);
}

.guide-popover {
  width: min(272px, calc(100vw - 28px));
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--border-gold);
  background: var(--bg-surface-strong);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(12px);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.guide-popover-title {
  padding: 2px 6px 4px;
  font-family: var(--font-serif);
  font-size: 0.78rem;
  letter-spacing: 0.05em;
  color: var(--accent-gold);
  border-bottom: 1px solid rgba(214, 168, 86, 0.16);
}

.guide-link {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 8px;
  border-radius: 8px;
  text-decoration: none;
  color: var(--text-parchment);
  transition: background-color 0.16s ease;
}

.guide-link:hover,
.guide-link:focus-visible {
  background: rgba(214, 168, 86, 0.12);
}

.guide-link-icon {
  font-size: 0.95rem;
  line-height: 1.3;
  flex-shrink: 0;
}

.guide-link-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.guide-link-title {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--text-parchment);
  line-height: 1.3;
}

.guide-link-desc {
  font-size: 0.73rem;
  color: var(--text-muted);
  line-height: 1.35;
}

@media (max-width: 640px) {
  .guide-dock {
    left: 10px;
    bottom: max(10px, env(safe-area-inset-bottom));
  }

  .guide-trigger {
    padding: 0 9px;
  }
}
</style>
