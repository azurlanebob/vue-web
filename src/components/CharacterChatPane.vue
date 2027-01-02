<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type { CharacterChatSession } from '@/composables/useCharacterSessions'
import { isSessionTurnBusy } from '@/composables/useCharacterSessions'
import type { SupportedLocale } from '@/i18n/locales'
import type { StoryMessages } from '@/i18n/storyMessages'
import {
  translateCharacterName,
  translateLocationDisplay,
  translateNpcInfo,
  translateWeather,
} from '@/i18n/gameTerms'
import type { ChatMessageItem } from '@/types/rpg'
import { formatStarTimeShort } from '@/utils/starCalendar'

const props = defineProps<{
  session: CharacterChatSession
  active: boolean
  locale: SupportedLocale
  wsStatus: 'connecting' | 'connected' | 'disconnected'
  adventurerName: string
  userSub?: string
  userAvatarUrl?: string | null
  showOriginalById: Record<string, boolean>
  messagesCopy: StoryMessages['chat']
  getNpcAvatar: (session: CharacterChatSession, senderId: string, msg?: ChatMessageItem) => string | null
  getCharacterAvatar?: (session: CharacterChatSession, characterId: string, msg?: ChatMessageItem) => string | null
}>()

const emit = defineEmits<{
  (e: 'load-older', characterId: string): void
  (e: 'confirm-time', characterId: string, optionId: string): void
  (e: 'toggle-original', messageId: string): void
  (e: 'avatar-broken', url: string): void
  (e: 'inspect-npc', payload: { npcId: string; imageUrl: string; displayName: string }): void
  (e: 'inspect-character', payload: { characterId: string; imageUrl: string; displayName: string; isSelf: boolean }): void
}>()

const feedRef = ref<HTMLElement | null>(null)
const isBusy = () => isSessionTurnBusy(props.session)
const showWaitingCard = () =>
  props.session.turnBusy && !props.session.hasStreamedInTurn && !props.session.pendingTimeConfirmation

function canToggleOriginal(msg: ChatMessageItem): boolean {
  if (msg.streaming || msg.translation_pending) return false
  if (msg.is_translated) return true
  if (msg.source_locale && msg.source_locale !== props.locale) {
    const orig = msg.original_content || msg.canonical_content
    return Boolean(orig && orig !== msg.content)
  }
  return false
}

function isActionMessage(msg: ChatMessageItem): boolean {
  return msg.beat_type === 'action_only' || msg.entry_type === 'action'
}

function stripActionAsterisks(text: string, isAction: boolean, streaming?: boolean): string {
  if (!text) return ''
  let cleaned = text.replace(/\*([^*\n]+)\*/g, '$1')
  if (isAction) {
    cleaned = cleaned.replace(/^\*+/, '')
    if (!streaming) {
      cleaned = cleaned.replace(/\*+$/, '').trim()
    }
  }
  return cleaned
}

function displayedMessageContent(msg: ChatMessageItem): string {
  const raw = props.showOriginalById[msg.id]
    ? msg.original_content || msg.canonical_content || msg.content
    : msg.content
  if (isActionMessage(msg)) {
    return stripActionAsterisks(raw, true, msg.streaming)
  }
  if (msg.sender_type === 'npc') {
    return stripActionAsterisks(raw, false, msg.streaming)
  }
  return raw
}

function displayLocation(loc?: string | null, translations?: Record<string, string> | null): string {
  return translateLocationDisplay(loc, props.locale, translations ?? props.session.scene.location_translations)
}

function matchesIdentityEntry(
  rawSenderName: string,
  entry: { name: string; canonical_name?: string; translations?: Record<string, string> },
): boolean {
  const clean = rawSenderName.trim().toLowerCase()
  if (!clean) return false
  if (entry.name.trim().toLowerCase() === clean) return true
  if (entry.canonical_name && entry.canonical_name.trim().toLowerCase() === clean) return true
  return Object.values(entry.translations ?? {}).some((v) => v.trim().toLowerCase() === clean)
}

function displayNpcSenderName(msg: ChatMessageItem): string {
  const matched = props.session.npcs.find((n) => n.id === msg.sender_id)
  const rawSender = msg.sender_name?.trim() || ''
  const msgTs = msg.star_timestamp || msg.scene_snapshot?.star_timestamp || 0

  if (matched?.nameTimeline && matched.nameTimeline.length > 0) {
    let resolvedEntry = matched.nameTimeline[0]
    if (msgTs > 0) {
      let best: (typeof matched.nameTimeline)[number] | undefined
      for (const item of matched.nameTimeline) {
        if (item.effective_star_timestamp > msgTs) {
          continue
        }
        if (
          item.effective_star_timestamp === msgTs &&
          rawSender &&
          !matchesIdentityEntry(rawSender, item) &&
          (!item.source_message_id || msg.id <= item.source_message_id)
        ) {
          continue
        }
        best = item
      }
      if (best) {
        resolvedEntry = best
      }
    } else if (rawSender) {
      const exact = matched.nameTimeline.find((item) => matchesIdentityEntry(rawSender, item))
      if (exact) {
        resolvedEntry = exact
      }
    }

    if (resolvedEntry) {
      return translateNpcInfo(
        msg.sender_id,
        {
          name: resolvedEntry.name || rawSender,
          canonicalName: resolvedEntry.canonical_name,
          translations: resolvedEntry.translations,
          bio: '',
        },
        props.locale,
      ).name
    }
  }

  // Safeguard: never overwrite a pre-rename historical sender_name (e.g. "呼救女子") with a
  // later renamed NPC profile ("安娜") if nameTimeline was not supplied.
  const matchesCurrentIdentity =
    matched &&
    rawSender &&
    matchesIdentityEntry(rawSender, {
      name: matched.name,
      canonical_name: matched.canonicalName,
      translations: matched.translations,
    })

  return translateNpcInfo(
    msg.sender_id,
    {
      name: msg.sender_name,
      canonicalName: !rawSender || matchesCurrentIdentity ? matched?.canonicalName : undefined,
      translations: !rawSender || matchesCurrentIdentity ? matched?.translations : undefined,
      bio: '',
    },
    props.locale,
  ).name
}

function displayPeerSenderName(msg: ChatMessageItem): string {
  const raw = msg.sender_name?.trim() || ''
  if (!raw || raw === '無名旅人') {
    return translateCharacterName(raw || '無名旅人', props.locale)
  }
  return raw
}

function isOwnUserMessage(msg: ChatMessageItem): boolean {
  if (!msg.sender_id.startsWith('char:')) return true
  return msg.sender_id === `char:${props.session.characterId}`
}

function peerCharacterId(msg: ChatMessageItem): string {
  return msg.sender_id.startsWith('char:') ? msg.sender_id.slice(5) : msg.sender_id
}

function resolveMessageCharacterAvatar(msg: ChatMessageItem): string | null {
  if (isOwnUserMessage(msg)) {
    const resolved = props.getCharacterAvatar?.(props.session, props.session.characterId, msg)
    if (resolved) return resolved
    if (msg.sender_avatar_url) return msg.sender_avatar_url
    return props.userAvatarUrl ?? null
  }
  const peerId = peerCharacterId(msg)
  const resolved = props.getCharacterAvatar?.(props.session, peerId, msg)
  if (resolved) return resolved
  return msg.sender_avatar_url || null
}

function formatMessageStarTime(msg: ChatMessageItem): string {
  if (msg.scene_snapshot?.star_time) {
    return formatStarTimeShort(msg.scene_snapshot.star_time, props.locale)
  }
  return ''
}

function handleScroll(): void {
  const el = feedRef.value
  if (!el) return
  props.session.scrollTop = el.scrollTop
  props.session.isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48
  if (el.scrollTop <= 40 && props.session.hasMore && !props.session.loadingMoreHistory) {
    emit('load-older', props.session.characterId)
  }
}

watch(
  () => props.active,
  (isActive) => {
    if (isActive) {
      void nextTick(() => {
        const el = feedRef.value
        if (!el) return
        if (props.session.isAtBottom) {
          el.scrollTop = el.scrollHeight
        } else {
          el.scrollTop = props.session.scrollTop
        }
      })
    }
  },
)

watch(
  () => props.session.messages.length,
  (nextLen, prevLen) => {
    const el = feedRef.value
    if (!el || !props.active) return
    const prevScrollHeight = el.scrollHeight
    const prevScrollTop = el.scrollTop
    const addedCount = nextLen - (prevLen ?? 0)
    const prependedOlder = addedCount > 1 && prevLen > 0 && !props.session.isAtBottom
    void nextTick(() => {
      const target = feedRef.value
      if (!target) return
      if (prependedOlder) {
        const diff = target.scrollHeight - prevScrollHeight
        target.scrollTop = prevScrollTop + Math.max(0, diff)
        props.session.scrollTop = target.scrollTop
      } else if (props.session.isAtBottom || props.session.turnBusy) {
        target.scrollTop = target.scrollHeight
        props.session.scrollTop = target.scrollTop
      }
    })
  },
)

watch(
  () => props.session.messages[props.session.messages.length - 1]?.content,
  () => {
    const el = feedRef.value
    if (!el || !props.active) return
    if (props.session.isAtBottom || props.session.turnBusy) {
      void nextTick(() => {
        if (feedRef.value) {
          feedRef.value.scrollTop = feedRef.value.scrollHeight
          props.session.scrollTop = feedRef.value.scrollTop
        }
      })
    }
  },
)

function scrollToBottom(): void {
  props.session.isAtBottom = true
  void nextTick(() => {
    if (feedRef.value) {
      feedRef.value.scrollTop = feedRef.value.scrollHeight
      props.session.scrollTop = feedRef.value.scrollTop
    }
  })
}

defineExpose({
  scrollToBottom,
  getScrollContainer: () => feedRef.value,
})
</script>

<template>
  <div
    v-show="active"
    ref="feedRef"
    class="chat-feed"
    aria-live="polite"
    :data-character-session="session.characterId"
    @scroll="handleScroll"
  >
    <div v-if="session.hasMore && session.nextCursor" class="older-chronicle-bar">
      <button
        type="button"
        class="btn-load-older"
        :disabled="session.loadingMoreHistory"
        @click="emit('load-older', session.characterId)"
      >
        {{ session.loadingMoreHistory ? messagesCopy.loadingOlderChronicleBtn : messagesCopy.loadOlderChronicleBtn }}
      </button>
    </div>

    <div v-if="session.chapterNotice" class="chapter-transition-pill" role="status">
      {{ session.chapterNotice }}
    </div>
    <div v-if="session.messages.length === 0 && !session.loadingHistory && session.sceneLoaded" class="empty-chronicle">
      <p class="empty-rune">{{ messagesCopy.emptyChronicleTitle }}</p>
      <p>{{ messagesCopy.emptyChronicleBody }}</p>
    </div>

    <template v-for="msg in session.messages" :key="msg.id">
      <!-- Scene Narrator Banner -->
      <article v-if="msg.sender_type === 'narrator'" class="msg-narrator">
        <div class="narrator-label">
          <span>
            ✦ {{ messagesCopy.narratorName }} ·
            {{ displayLocation(msg.scene_snapshot?.location || session.scene.location, msg.scene_snapshot?.location_translations) }}
            · {{ translateWeather(msg.scene_snapshot?.weather || session.scene.weather, locale) }} ✦
          </span>
          <time v-if="formatMessageStarTime(msg)" class="msg-star-time">{{ formatMessageStarTime(msg) }}</time>
          <span v-if="msg.llm_model" class="msg-model-tag" :class="{ fallback: msg.llm_fallback }">
            {{ msg.llm_fallback ? messagesCopy.fallbackTag : '' }}{{ msg.llm_provider }} / {{ msg.llm_model }}
          </span>
          <button
            v-if="canToggleOriginal(msg)"
            type="button"
            class="btn-toggle-original"
            @click="emit('toggle-original', msg.id)"
          >
            {{ showOriginalById[msg.id] ? messagesCopy.showTranslated : messagesCopy.showOriginal }}
          </button>
        </div>
        <p class="narrator-text">
          {{ displayedMessageContent(msg) }}<span v-if="msg.streaming" class="stream-cursor" aria-hidden="true">▍</span>
        </p>
      </article>

      <!-- Independent Player & Peer Traveler Action Bar -->
      <article
        v-else-if="msg.sender_type === 'user' && isActionMessage(msg)"
        class="msg-action-bar"
        :class="isOwnUserMessage(msg) ? 'is-user' : 'is-peer-traveler'"
      >
        <template v-if="!isOwnUserMessage(msg)">
          <button
            v-if="resolveMessageCharacterAvatar(msg)"
            type="button"
            class="action-avatar-btn"
            :title="locale.startsWith('zh') ? '點擊展開全身立繪' : 'Expand full-body portrait'"
            @click="
              emit('inspect-character', {
                characterId: peerCharacterId(msg),
                imageUrl: resolveMessageCharacterAvatar(msg)!,
                displayName: displayPeerSenderName(msg),
                isSelf: false,
              })
            "
          >
            <img
              :src="resolveMessageCharacterAvatar(msg)!"
              :alt="displayPeerSenderName(msg)"
              class="action-avatar"
              @error="emit('avatar-broken', resolveMessageCharacterAvatar(msg)!)"
            />
          </button>
          <div v-else class="action-avatar-monogram peer-avatar-monogram">
            {{ displayPeerSenderName(msg).slice(0, 1) }}
          </div>
          <div class="action-bar-body">
            <span class="action-actor-name">{{ displayPeerSenderName(msg) }}</span>
            <p class="action-bar-text">{{ displayedMessageContent(msg) }}</p>
            <time v-if="formatMessageStarTime(msg)" class="msg-star-time">{{ formatMessageStarTime(msg) }}</time>
            <button
              v-if="canToggleOriginal(msg)"
              type="button"
              class="btn-toggle-original"
              @click="emit('toggle-original', msg.id)"
            >
              {{ showOriginalById[msg.id] ? messagesCopy.showTranslated : messagesCopy.showOriginal }}
            </button>
          </div>
        </template>
        <template v-else>
          <div class="action-bar-body">
            <span class="action-actor-name">
              {{ msg.sender_id === userSub || isOwnUserMessage(msg) ? adventurerName : translateCharacterName(msg.sender_name, locale) }}
            </span>
            <p class="action-bar-text">{{ displayedMessageContent(msg) }}</p>
            <time v-if="formatMessageStarTime(msg)" class="msg-star-time">{{ formatMessageStarTime(msg) }}</time>
            <button
              v-if="canToggleOriginal(msg)"
              type="button"
              class="btn-toggle-original"
              @click="emit('toggle-original', msg.id)"
            >
              {{ showOriginalById[msg.id] ? messagesCopy.showTranslated : messagesCopy.showOriginal }}
            </button>
          </div>
          <button
            v-if="resolveMessageCharacterAvatar(msg)"
            type="button"
            class="action-avatar-btn"
            :title="locale.startsWith('zh') ? '點擊展開全身立繪' : 'Expand full-body portrait'"
            @click="
              emit('inspect-character', {
                characterId: session.characterId,
                imageUrl: resolveMessageCharacterAvatar(msg)!,
                displayName: adventurerName,
                isSelf: true,
              })
            "
          >
            <img
              :src="resolveMessageCharacterAvatar(msg)!"
              :alt="adventurerName"
              class="action-avatar"
              @error="emit('avatar-broken', resolveMessageCharacterAvatar(msg)!)"
            />
          </button>
        </template>
      </article>

      <!-- Player & Peer Traveler Bubbles -->
      <article
        v-else-if="msg.sender_type === 'user'"
        class="msg-row"
        :class="isOwnUserMessage(msg) ? 'is-user' : 'is-peer-traveler'"
      >
        <template v-if="!isOwnUserMessage(msg)">
          <button
            v-if="resolveMessageCharacterAvatar(msg)"
            type="button"
            class="msg-avatar-btn"
            :title="locale.startsWith('zh') ? '點擊展開全身立繪' : 'Expand full-body portrait'"
            @click="
              emit('inspect-character', {
                characterId: peerCharacterId(msg),
                imageUrl: resolveMessageCharacterAvatar(msg)!,
                displayName: displayPeerSenderName(msg),
                isSelf: false,
              })
            "
          >
            <img
              :src="resolveMessageCharacterAvatar(msg)!"
              :alt="displayPeerSenderName(msg)"
              class="msg-avatar"
              @error="emit('avatar-broken', resolveMessageCharacterAvatar(msg)!)"
            />
          </button>
          <div v-else class="msg-avatar npc-avatar-monogram peer-avatar-monogram">
            {{ displayPeerSenderName(msg).slice(0, 1) }}
          </div>
          <div class="bubble peer-bubble" :class="{ 'is-action-only': isActionMessage(msg) }">
            <div class="bubble-header">
              <span>{{ displayPeerSenderName(msg) }}</span>
              <time v-if="formatMessageStarTime(msg)" class="msg-star-time">{{ formatMessageStarTime(msg) }}</time>
              <button
                v-if="canToggleOriginal(msg)"
                type="button"
                class="btn-toggle-original"
                @click="emit('toggle-original', msg.id)"
              >
                {{ showOriginalById[msg.id] ? messagesCopy.showTranslated : messagesCopy.showOriginal }}
              </button>
            </div>
            <p class="bubble-body">{{ displayedMessageContent(msg) }}</p>
          </div>
        </template>
        <template v-else>
          <div class="bubble user-bubble" :class="{ 'is-action-only': isActionMessage(msg) }">
            <div class="bubble-header">
              <span>{{ msg.sender_id === userSub || isOwnUserMessage(msg) ? adventurerName : translateCharacterName(msg.sender_name, locale) }}</span>
              <time v-if="formatMessageStarTime(msg)" class="msg-star-time">{{ formatMessageStarTime(msg) }}</time>
              <button
                v-if="canToggleOriginal(msg)"
                type="button"
                class="btn-toggle-original"
                @click="emit('toggle-original', msg.id)"
              >
                {{ showOriginalById[msg.id] ? messagesCopy.showTranslated : messagesCopy.showOriginal }}
              </button>
            </div>
            <p class="bubble-body">{{ displayedMessageContent(msg) }}</p>
          </div>
          <button
            v-if="resolveMessageCharacterAvatar(msg)"
            type="button"
            class="msg-avatar-btn"
            :title="locale.startsWith('zh') ? '點擊展開全身立繪' : 'Expand full-body portrait'"
            @click="
              emit('inspect-character', {
                characterId: session.characterId,
                imageUrl: resolveMessageCharacterAvatar(msg)!,
                displayName: adventurerName,
                isSelf: true,
              })
            "
          >
            <img
              :src="resolveMessageCharacterAvatar(msg)!"
              :alt="adventurerName"
              class="msg-avatar"
              @error="emit('avatar-broken', resolveMessageCharacterAvatar(msg)!)"
            />
          </button>
        </template>
      </article>

      <!-- Independent NPC Action Bar (left-aligned, attributed, low-key strip without bubble/badge) -->
      <article
        v-else-if="msg.sender_type === 'npc' && isActionMessage(msg)"
        class="msg-action-bar is-npc"
      >
        <button
          v-if="getNpcAvatar(session, msg.sender_id, msg)"
          type="button"
          class="action-avatar-btn"
          :title="locale.startsWith('zh') ? '點擊展開全身立繪' : 'Expand full-body portrait'"
          @click="
            emit('inspect-npc', {
              npcId: msg.sender_id,
              imageUrl: getNpcAvatar(session, msg.sender_id, msg)!,
              displayName: displayNpcSenderName(msg),
            })
          "
        >
          <img
            :src="getNpcAvatar(session, msg.sender_id, msg)!"
            :alt="displayNpcSenderName(msg)"
            class="action-avatar"
            @error="emit('avatar-broken', getNpcAvatar(session, msg.sender_id, msg) || '')"
          />
        </button>
        <div v-else class="action-avatar-monogram">{{ displayNpcSenderName(msg).slice(0, 1) }}</div>
        <div class="action-bar-body">
          <span class="action-actor-name">{{ displayNpcSenderName(msg) }}</span>
          <p class="action-bar-text">
            {{ displayedMessageContent(msg) }}<span v-if="msg.streaming" class="stream-cursor" aria-hidden="true">▍</span>
          </p>
          <time v-if="formatMessageStarTime(msg)" class="msg-star-time">{{ formatMessageStarTime(msg) }}</time>
          <span v-if="msg.llm_model" class="msg-model-tag" :class="{ fallback: msg.llm_fallback }">
            {{ msg.llm_fallback ? messagesCopy.fallbackTag : '' }}{{ msg.llm_provider }} · {{ msg.llm_model }}
          </span>
          <span v-if="msg.streaming" class="typing-indicator">{{ messagesCopy.narratorStreaming }}</span>
          <span v-else-if="msg.translation_pending" class="typing-indicator">{{ messagesCopy.translatingHint }}</span>
          <button
            v-if="canToggleOriginal(msg)"
            type="button"
            class="btn-toggle-original"
            @click="emit('toggle-original', msg.id)"
          >
            {{ showOriginalById[msg.id] ? messagesCopy.showTranslated : messagesCopy.showOriginal }}
          </button>
        </div>
      </article>

      <!-- NPC Character Dialogue Card -->
      <article
        v-else
        class="msg-row is-npc"
        :class="{ 'is-interrupt': msg.beat_type === 'interrupt' }"
      >
        <button
          v-if="getNpcAvatar(session, msg.sender_id, msg)"
          type="button"
          class="msg-avatar-btn"
          :title="locale.startsWith('zh') ? '點擊展開全身立繪' : 'Expand full-body portrait'"
          @click="
            emit('inspect-npc', {
              npcId: msg.sender_id,
              imageUrl: getNpcAvatar(session, msg.sender_id, msg)!,
              displayName: displayNpcSenderName(msg),
            })
          "
        >
          <img
            :src="getNpcAvatar(session, msg.sender_id, msg)!"
            :alt="displayNpcSenderName(msg)"
            class="msg-avatar"
            @error="emit('avatar-broken', getNpcAvatar(session, msg.sender_id, msg) || '')"
          />
        </button>
        <div v-else class="msg-avatar npc-avatar-monogram">{{ displayNpcSenderName(msg).slice(0, 1) }}</div>
        <div
          class="bubble npc-bubble"
          :class="{ 'is-interrupt': msg.beat_type === 'interrupt' }"
        >
          <div class="bubble-header">
            <span>{{ displayNpcSenderName(msg) }}</span>
            <span v-if="msg.beat_type === 'interrupt'" class="beat-tag is-interrupt">{{ messagesCopy.interruptBadge }}</span>
            <time v-if="formatMessageStarTime(msg)" class="msg-star-time">{{ formatMessageStarTime(msg) }}</time>
            <span v-if="msg.llm_model" class="msg-model-tag" :class="{ fallback: msg.llm_fallback }">
              {{ msg.llm_fallback ? messagesCopy.fallbackTag : '' }}{{ msg.llm_provider }} · {{ msg.llm_model }}
            </span>
            <span v-if="msg.streaming" class="typing-indicator">{{ messagesCopy.narratorStreaming }}</span>
            <span v-else-if="msg.translation_pending" class="typing-indicator">{{ messagesCopy.translatingHint }}</span>
            <button
              v-if="canToggleOriginal(msg)"
              type="button"
              class="btn-toggle-original"
              @click="emit('toggle-original', msg.id)"
            >
              {{ showOriginalById[msg.id] ? messagesCopy.showTranslated : messagesCopy.showOriginal }}
            </button>
          </div>
          <p class="bubble-body">
            {{ displayedMessageContent(msg) }}<span v-if="msg.streaming" class="stream-cursor" aria-hidden="true">▍</span>
          </p>
        </div>
      </article>
    </template>

    <!-- Fuzzy Time Advance Confirmation Card (Paused until player confirms) -->
    <aside v-if="session.pendingTimeConfirmation" class="time-confirm-card" role="status" aria-live="polite">
      <div class="time-confirm-head">
        <strong>{{ messagesCopy.timeConfirmTitle }}</strong>
        <span class="time-confirm-reason">{{ session.pendingTimeConfirmation.reason }}</span>
      </div>
      <p class="time-confirm-quote">「{{ session.pendingTimeConfirmation.original_text }}」</p>
      <p class="time-confirm-current">
        {{ messagesCopy.timeConfirmCurrent }}<b>{{ formatStarTimeShort(session.pendingTimeConfirmation.current_time, locale) }}</b>
      </p>
      <div class="time-confirm-actions">
        <button
          v-for="opt in session.pendingTimeConfirmation.options"
          :key="opt.id"
          type="button"
          class="time-confirm-btn"
          :class="{ recommended: opt.next_morning }"
          :disabled="wsStatus !== 'connected' || isBusy()"
          @click="emit('confirm-time', session.characterId, opt.id)"
        >
          {{ opt.next_morning ? messagesCopy.timeConfirmRecommended : '' }}{{ opt.label }}
        </button>
      </div>
    </aside>

    <!-- Immersive Fantasy Turn Waiting Status Card (BOB-20) -->
    <aside v-if="showWaitingCard()" class="turn-waiting-card" role="status" aria-live="polite">
      <div class="turn-waiting-sigil" aria-hidden="true">
        <svg class="waiting-compass-svg" viewBox="0 0 48 48" fill="none">
          <circle cx="24" cy="24" r="19" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="4 3" />
          <circle cx="24" cy="24" r="13" stroke="currentColor" stroke-opacity="0.65" stroke-width="1.25" />
          <path d="M24 5L27 21L43 24L27 27L24 43L21 27L5 24L21 21Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" />
          <circle cx="24" cy="24" r="2.8" fill="currentColor" />
        </svg>
      </div>
      <div class="turn-waiting-copy">
        <p class="turn-waiting-text">
          {{ session.turnWaitingLong || session.turnPhase === 'waiting_gpu' ? messagesCopy.turnWaitingLongText : messagesCopy.turnThinkingText }}
        </p>
        <span class="turn-waiting-dots" aria-hidden="true">
          <span></span><span></span><span></span>
        </span>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.chat-feed {
  flex: 1;
  overflow-y: auto;
  padding: 1.15rem 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.older-chronicle-bar {
  display: flex;
  justify-content: center;
  padding-bottom: 0.25rem;
}

.btn-load-older {
  padding: 0.36rem 0.95rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.38);
  background: rgba(214, 168, 86, 0.1);
  color: #f6dfad;
  font-size: 0.78rem;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s;
}

.btn-load-older:hover:not(:disabled) {
  background: rgba(214, 168, 86, 0.22);
  border-color: var(--accent-gold);
}

.btn-load-older:disabled {
  opacity: 0.55;
  cursor: wait;
}

.empty-chronicle {
  margin: auto;
  max-width: 28rem;
  text-align: center;
  padding: 1.5rem;
  border-radius: 0.9rem;
  border: 1px dashed rgba(214, 168, 86, 0.35);
  color: var(--text-muted);
}

.empty-rune {
  margin: 0 0 0.5rem;
  font-family: var(--font-serif);
  color: var(--accent-gold);
  letter-spacing: 0.14em;
}

.chapter-transition-pill {
  align-self: center;
  padding: 0.32rem 0.85rem;
  border-radius: 999px;
  font-size: 0.78rem;
  background: rgba(214, 168, 86, 0.16);
  border: 1px solid rgba(214, 168, 86, 0.42);
  color: #f9e8be;
  margin-bottom: 0.4rem;
}

.msg-narrator {
  margin: 0.25rem auto;
  width: min(100%, 42rem);
  padding: 0.85rem 1.25rem;
  border-radius: 0.85rem;
  text-align: center;
  background: linear-gradient(90deg, rgba(214, 168, 86, 0.06), rgba(214, 168, 86, 0.16), rgba(214, 168, 86, 0.06));
  border-top: 1px solid rgba(214, 168, 86, 0.38);
  border-bottom: 1px solid rgba(214, 168, 86, 0.38);
}

.narrator-label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  font-size: 0.74rem;
  letter-spacing: 0.16em;
  color: var(--accent-gold);
  margin-bottom: 0.3rem;
}

.narrator-text {
  margin: 0;
  font-family: var(--font-serif);
  font-style: italic;
  color: #f6eedc;
}

.msg-row {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
}

.msg-row.is-user {
  justify-content: flex-end;
}

.msg-avatar-btn {
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  flex-shrink: 0;
  border-radius: 0.65rem;
  line-height: 0;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.msg-avatar-btn:hover {
  transform: scale(1.05);
  box-shadow: 0 0 0 2px rgba(214, 168, 86, 0.55);
}

.msg-avatar {
  width: 2.6rem;
  height: 2.6rem;
  border-radius: 0.65rem;
  object-fit: cover;
  object-position: center 14%;
  border: 1px solid var(--border-gold);
  flex-shrink: 0;
  display: block;
}

.npc-avatar-monogram {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 30% 30%, rgba(167, 139, 250, 0.28), rgba(20, 15, 32, 0.92));
  color: #f3e8ff;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 1.1rem;
  border: 1px solid var(--border-gold);
}

.bubble {
  max-width: min(82%, 38rem);
  padding: 0.75rem 1rem;
  border-radius: 0.9rem;
}

.msg-action-bar {
  align-self: flex-start;
  max-width: min(80%, 36rem);
  display: flex;
  align-items: center;
  gap: 0.52rem;
  padding: 0.36rem 0.78rem 0.36rem 0.52rem;
  border-radius: 0.6rem;
  border-left: 2px solid rgba(214, 168, 86, 0.38);
  background: rgba(24, 21, 33, 0.42);
  color: rgba(236, 224, 200, 0.86);
}

.msg-action-bar.is-user {
  align-self: flex-end;
  padding: 0.36rem 0.52rem 0.36rem 0.78rem;
  border-left: none;
  border-right: 2px solid rgba(240, 201, 122, 0.48);
  background: rgba(114, 72, 30, 0.24);
}

.msg-action-bar.is-peer-traveler {
  border-left-color: rgba(94, 212, 198, 0.45);
  background: rgba(22, 40, 52, 0.42);
}

.action-avatar-btn {
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  flex-shrink: 0;
  border-radius: 999px;
  line-height: 0;
  transition: transform 0.16s ease, box-shadow 0.16s ease;
}

.action-avatar-btn:hover {
  transform: scale(1.06);
  box-shadow: 0 0 0 2px rgba(214, 168, 86, 0.45);
}

.action-avatar {
  width: 1.45rem;
  height: 1.45rem;
  border-radius: 999px;
  object-fit: cover;
  object-position: center 14%;
  border: 1px solid rgba(214, 168, 86, 0.42);
  display: block;
}

.action-avatar-monogram {
  width: 1.45rem;
  height: 1.45rem;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.72rem;
  font-weight: 700;
  background: rgba(167, 139, 250, 0.22);
  color: #f3e8ff;
  border: 1px solid rgba(214, 168, 86, 0.38);
  flex-shrink: 0;
}

.action-bar-body {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.28rem 0.48rem;
  min-width: 0;
}

.action-actor-name {
  font-size: 0.74rem;
  font-weight: 600;
  color: rgba(214, 168, 86, 0.88);
  white-space: nowrap;
}

.action-bar-text {
  margin: 0;
  font-size: 0.86rem;
  font-style: italic;
  color: rgba(236, 224, 200, 0.84);
  white-space: pre-wrap;
  word-break: break-word;
}

.npc-bubble {
  background: rgba(29, 24, 39, 0.9);
  border: 1px solid rgba(214, 168, 86, 0.28);
}

.user-bubble.is-action-only,
.peer-bubble.is-action-only {
  background: rgba(24, 21, 33, 0.48);
  border-style: dashed;
  border-color: rgba(214, 168, 86, 0.26);
}

.user-bubble.is-action-only .bubble-body,
.peer-bubble.is-action-only .bubble-body {
  font-style: italic;
  color: rgba(236, 224, 200, 0.88);
}

.npc-bubble.is-interrupt {
  border-color: rgba(224, 145, 69, 0.62);
  box-shadow: 0 0 0 1px rgba(224, 145, 69, 0.18);
}

.beat-tag {
  font-size: 0.68rem;
  font-weight: 600;
  padding: 0.08rem 0.42rem;
  border-radius: 999px;
  letter-spacing: 0.03em;
}

.beat-tag.is-interrupt {
  color: #ffd6a5;
  background: rgba(224, 145, 69, 0.18);
  border: 1px solid rgba(224, 145, 69, 0.46);
}

.user-bubble {
  background: linear-gradient(135deg, rgba(164, 112, 42, 0.34), rgba(114, 72, 30, 0.44));
  border: 1px solid rgba(240, 201, 122, 0.48);
}

.peer-bubble {
  background: linear-gradient(135deg, rgba(31, 61, 68, 0.72), rgba(22, 40, 52, 0.85));
  border: 1px solid rgba(94, 212, 198, 0.38);
}

.peer-avatar-monogram {
  background: radial-gradient(circle at 30% 30%, rgba(94, 212, 198, 0.25), rgba(18, 30, 38, 0.92));
  color: #ccf6ee;
  border-color: rgba(94, 212, 198, 0.45);
}

.bubble-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.78rem;
  font-weight: 600;
  color: var(--accent-gold);
  margin-bottom: 0.25rem;
}

.msg-star-time {
  font-size: 0.68rem;
  color: rgba(246, 224, 175, 0.72);
  font-variant-numeric: tabular-nums;
}

.msg-model-tag {
  font-size: 0.66rem;
  padding: 0.08rem 0.4rem;
  border-radius: 999px;
  background: rgba(76, 201, 240, 0.12);
  border: 1px solid rgba(76, 201, 240, 0.28);
  color: #bceeff;
  font-weight: 500;
}

.msg-model-tag.fallback {
  background: rgba(240, 173, 78, 0.16);
  border-color: rgba(240, 173, 78, 0.42);
  color: #ffd48f;
}

.typing-indicator {
  font-size: 0.68rem;
  color: var(--accent-arcane);
}

.btn-toggle-original {
  margin-left: auto;
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.38);
  background: rgba(214, 168, 86, 0.1);
  color: var(--accent-gold);
  font-size: 0.7rem;
  cursor: pointer;
}

.btn-toggle-original:hover {
  background: rgba(214, 168, 86, 0.22);
}

.bubble-body {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 0.94rem;
}

.stream-cursor {
  display: inline-block;
  margin-left: 2px;
  color: var(--accent-arcane);
  animation: blink 0.85s steps(2, start) infinite;
}

.time-confirm-card {
  margin: 0.75rem 0;
  padding: 0.85rem 1rem;
  border-radius: 0.85rem;
  border: 1px solid rgba(214, 168, 86, 0.6);
  background: linear-gradient(150deg, rgba(44, 32, 18, 0.85), rgba(20, 15, 28, 0.92));
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.time-confirm-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.4rem;
  font-size: 0.86rem;
  color: var(--accent-gold);
}

.time-confirm-reason {
  font-size: 0.74rem;
  color: var(--text-muted);
}

.time-confirm-quote {
  margin: 0;
  font-size: 0.84rem;
  font-style: italic;
  color: var(--text-parchment);
}

.time-confirm-current {
  margin: 0;
  font-size: 0.78rem;
  color: var(--text-muted);
}

.time-confirm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
  margin-top: 0.25rem;
}

.time-confirm-btn {
  padding: 0.38rem 0.75rem;
  border-radius: 0.55rem;
  border: 1px solid rgba(214, 168, 86, 0.36);
  background: rgba(255, 255, 255, 0.05);
  color: var(--text-parchment);
  font-size: 0.78rem;
  cursor: pointer;
}

.time-confirm-btn.recommended {
  border-color: var(--accent-gold);
  background: rgba(214, 168, 86, 0.22);
  color: #fff2cf;
  font-weight: 700;
}

.time-confirm-btn:hover:not(:disabled) {
  border-color: var(--accent-gold);
  background: rgba(214, 168, 86, 0.28);
}

.time-confirm-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.turn-waiting-card {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  margin: 0.25rem 0;
  padding: 0.75rem 1rem;
  border-radius: 0.85rem;
  border: 1px solid rgba(214, 168, 86, 0.38);
  background: linear-gradient(120deg, rgba(28, 22, 42, 0.88), rgba(42, 31, 22, 0.78));
  color: #f5e6c4;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.32);
}

.turn-waiting-sigil {
  width: 2.3rem;
  height: 2.3rem;
  color: var(--accent-gold);
  flex-shrink: 0;
  display: grid;
  place-items: center;
}

.waiting-compass-svg {
  width: 100%;
  height: 100%;
  animation: astral-spin 9s linear infinite;
}

.turn-waiting-copy {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  flex-wrap: wrap;
}

.turn-waiting-text {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 0.88rem;
  color: #f5e6c4;
}

.turn-waiting-dots {
  display: inline-flex;
  gap: 0.25rem;
}

.turn-waiting-dots span {
  width: 0.35rem;
  height: 0.35rem;
  border-radius: 50%;
  background: var(--accent-gold);
  animation: rune-pulse 1.4s ease-in-out infinite;
}

.turn-waiting-dots span:nth-child(2) {
  animation-delay: 0.2s;
}

.turn-waiting-dots span:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes blink {
  to {
    visibility: hidden;
  }
}

@keyframes astral-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes rune-pulse {
  0%,
  80%,
  100% {
    opacity: 0.28;
    transform: scale(0.82);
  }
  40% {
    opacity: 1;
    transform: scale(1.1);
  }
}
</style>
