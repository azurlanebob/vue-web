<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth'

const router = useRouter()
const { loginWithGoogleCredential } = useAuth()

const googleBtnContainer = ref<HTMLElement | null>(null)
const errorMessage = ref<string | null>(null)
const isSdkReady = ref(false)

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

function mountGoogleSignIn(): void {
  if (!googleClientId || googleClientId.startsWith('your-google-client-id')) {
    errorMessage.value = '尚未設定 VITE_GOOGLE_CLIENT_ID，無法初始化 Google 登入。'
    return
  }

  const gsi = window.google?.accounts?.id
  if (!gsi || !googleBtnContainer.value) {
    return
  }

  gsi.initialize({
    client_id: googleClientId,
    callback: (response) => {
      try {
        errorMessage.value = null
        loginWithGoogleCredential(response.credential)
        void router.push({ name: 'tavern' })
      } catch (err) {
        errorMessage.value = err instanceof Error ? err.message : 'Google 驗證失敗，請重試。'
      }
    },
    auto_select: false,
    cancel_on_tap_outside: true,
  })

  googleBtnContainer.value.innerHTML = ''
  gsi.renderButton(googleBtnContainer.value, {
    type: 'standard',
    theme: 'filled_black',
    size: 'large',
    text: 'signin_with',
    shape: 'pill',
    logo_alignment: 'left',
    width: 300,
    locale: 'zh_TW',
  })

  isSdkReady.value = true
}

onMounted(() => {
  if (window.google?.accounts?.id) {
    mountGoogleSignIn()
    return
  }

  let attempts = 0
  const timer = window.setInterval(() => {
    attempts += 1
    if (window.google?.accounts?.id) {
      window.clearInterval(timer)
      mountGoogleSignIn()
    } else if (attempts >= 40) {
      window.clearInterval(timer)
      errorMessage.value = '無法載入 Google 登入服務，請確認網路連線後重新整理頁面。'
    }
  }, 150)
})
</script>

<template>
  <main class="gate-page">
    <div class="gate-backdrop" aria-hidden="true"></div>
    <div class="gate-vignette" aria-hidden="true"></div>
    <div class="ember-glow ember-left" aria-hidden="true"></div>
    <div class="ember-glow ember-right" aria-hidden="true"></div>

    <section class="guild-card" aria-labelledby="guild-title">
      <div class="crest" aria-hidden="true">
        <span class="crest-rune">✦</span>
        <span class="crest-sword">⚔️</span>
        <span class="crest-rune">✦</span>
      </div>

      <p class="realm-kicker">STORING · 劍與魔法之境</p>
      <h1 id="guild-title" class="guild-title">Storing 冒險者公會</h1>
      <p class="guild-subtitle">
        踏入港邊酒館與多變的奇幻大陸——不再受限於單一職業，建立你的多角色身份卡，在風起轉涼的黃昏裡與活生生的多位 AI 冒險夥伴共同譜寫篇章。
      </p>

      <ul class="feature-pills" aria-label="世界特色">
        <li>🪪 自由混搭身份卡（聖光・打鐵・劍術並存）</li>
        <li>🎭 多角色切換與 NPC 獨立情報認知</li>
        <li>🌩️ 動態天氣與多 NPC 即時串流</li>
      </ul>

      <div class="divider" aria-hidden="true">
        <span>公會紋章驗證</span>
      </div>

      <div class="auth-box">
        <div
          ref="googleBtnContainer"
          class="google-btn-slot"
          aria-label="使用 Google 帳號登入冒險者公會"
        ></div>

        <p v-if="!isSdkReady && !errorMessage" class="status-hint">
          正在喚醒星界傳送門（載入 Google 登入中）…
        </p>

        <p v-if="errorMessage" class="error-banner" role="alert">
          {{ errorMessage }}
        </p>

        <p class="lock-notice">
          🔒 僅限持有 Google 冒險者通行證之旅人方可推開公會大門。
        </p>
      </div>
    </section>
  </main>
</template>

<style scoped>
.gate-page {
  position: relative;
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: clamp(1.25rem, 3vw, 2.5rem);
  overflow: hidden;
  isolation: isolate;
}

.gate-backdrop {
  position: fixed;
  inset: 0;
  background: url('/assets/tavern-hero.jpg') center center / cover no-repeat;
  transform: scale(1.03);
  filter: saturate(0.92) contrast(1.06) brightness(0.58);
  z-index: -3;
}

.gate-vignette {
  position: fixed;
  inset: 0;
  background:
    radial-gradient(circle at 50% 38%, rgba(20, 14, 24, 0.25) 0%, rgba(10, 8, 13, 0.86) 76%),
    linear-gradient(180deg, rgba(11, 9, 14, 0.55) 0%, rgba(11, 9, 14, 0.92) 100%);
  z-index: -2;
}

.ember-glow {
  position: fixed;
  width: 34rem;
  height: 34rem;
  border-radius: 50%;
  pointer-events: none;
  filter: blur(90px);
  opacity: 0.24;
  z-index: -1;
}

.ember-left {
  bottom: -10rem;
  left: -8rem;
  background: radial-gradient(circle, var(--accent-ember), transparent 70%);
}

.ember-right {
  top: -10rem;
  right: -8rem;
  background: radial-gradient(circle, var(--accent-arcane), transparent 70%);
}

.guild-card {
  width: min(100%, 34rem);
  padding: clamp(2rem, 4vw, 3rem) clamp(1.5rem, 4vw, 2.75rem);
  border-radius: 1.25rem;
  background: linear-gradient(165deg, rgba(24, 19, 32, 0.88) 0%, rgba(14, 11, 19, 0.94) 100%);
  border: 1px solid var(--border-gold);
  box-shadow:
    0 30px 80px rgba(0, 0, 0, 0.72),
    inset 0 1px 0 rgba(240, 201, 122, 0.28),
    0 0 42px rgba(224, 178, 92, 0.08);
  backdrop-filter: blur(14px);
  text-align: center;
}

.crest {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.9rem;
  padding: 0.45rem 1.15rem;
  border-radius: 999px;
  border: 1px solid var(--border-gold);
  background: rgba(214, 168, 86, 0.1);
}

.crest-rune {
  color: var(--accent-gold);
  font-size: 0.95rem;
}

.crest-sword {
  font-size: 1.35rem;
}

.realm-kicker {
  margin: 0 0 0.45rem;
  font-family: var(--font-display);
  font-size: 0.78rem;
  letter-spacing: 0.2em;
  color: var(--accent-gold);
}

.guild-title {
  margin: 0 0 0.9rem;
  font-family: var(--font-serif);
  font-size: clamp(1.85rem, 4vw, 2.45rem);
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--text-parchment);
  text-shadow: 0 4px 20px rgba(0, 0, 0, 0.6);
}

.guild-subtitle {
  margin: 0 auto 1.5rem;
  max-width: 28rem;
  font-size: 0.96rem;
  color: var(--text-muted);
}

.feature-pills {
  list-style: none;
  padding: 0;
  margin: 0 0 1.75rem;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.55rem;
}

.feature-pills li {
  padding: 0.35rem 0.8rem;
  border-radius: 999px;
  font-size: 0.82rem;
  color: #e9dec8;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(214, 168, 86, 0.22);
}

.divider {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  margin-bottom: 1.4rem;
  color: var(--accent-gold);
  font-size: 0.8rem;
  letter-spacing: 0.15em;
}

.divider::before,
.divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--border-gold), transparent);
}

.auth-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
}

.google-btn-slot {
  min-height: 44px;
  display: flex;
  justify-content: center;
  align-items: center;
  /* 隔離全域 dark color-scheme，避免瀏覽器為跨網域 light iframe 強制補上不透明白底 */
  color-scheme: light;
}

.google-btn-slot :deep(iframe) {
  color-scheme: light;
  background-color: transparent;
}

.status-hint {
  margin: 0;
  font-size: 0.85rem;
  color: var(--accent-arcane);
}

.error-banner {
  margin: 0;
  padding: 0.65rem 1rem;
  border-radius: 0.65rem;
  font-size: 0.86rem;
  color: #ffd5d5;
  background: rgba(185, 48, 48, 0.25);
  border: 1px solid rgba(240, 100, 100, 0.45);
}

.lock-notice {
  margin: 0.25rem 0 0;
  font-size: 0.8rem;
  color: rgba(182, 169, 148, 0.78);
}
</style>
