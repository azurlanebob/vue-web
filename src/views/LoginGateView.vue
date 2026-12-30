<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '@/composables/useAuth'
import { useLocale } from '@/composables/useLocale'
import type { SupportedLocale } from '@/i18n/locales'
import { formatFrontendVersionLabel } from '@/utils/appVersion'

const router = useRouter()
const { exchangeGoogleCredential, sessionExpired } = useAuth()
const { locale, localeOptions, loginMessages, storybookMessages, storyMessages, googleLocale, setLocale, syncDetectedLocale } = useLocale()

syncDetectedLocale()

const googleBtnContainer = ref<HTMLElement | null>(null)
const errorMessage = ref<string | null>(null)
const isSdkReady = ref(false)
const isSigningIn = ref(false)
const frontendVersionLabel = formatFrontendVersionLabel()

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

function mountGoogleSignIn(): void {
  if (!googleClientId || googleClientId.startsWith('your-google-client-id')) {
    errorMessage.value = loginMessages.value.missingClientIdError
    return
  }

  const gsi = window.google?.accounts?.id
  if (!gsi || !googleBtnContainer.value) {
    return
  }

  gsi.initialize({
    client_id: googleClientId,
    callback: async (response) => {
      try {
        errorMessage.value = null
        isSigningIn.value = true
        await exchangeGoogleCredential(response.credential)
        await router.push({ name: 'story' })
      } catch (err) {
        errorMessage.value =
          err instanceof Error && err.message ? err.message : loginMessages.value.authFailedError
      } finally {
        isSigningIn.value = false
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
    locale: googleLocale.value,
  })

  isSdkReady.value = true
}

function handleLocaleChange(event: Event): void {
  const select = event.target as HTMLSelectElement
  setLocale(select.value as SupportedLocale)
  if (!googleClientId || googleClientId.startsWith('your-google-client-id')) {
    errorMessage.value = loginMessages.value.missingClientIdError
  } else if (window.google?.accounts?.id) {
    mountGoogleSignIn()
  }
}

onMounted(() => {
  syncDetectedLocale()

  if (!googleClientId || googleClientId.startsWith('your-google-client-id')) {
    errorMessage.value = loginMessages.value.missingClientIdError
    return
  }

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
      errorMessage.value = loginMessages.value.sdkLoadError
    }
  }, 150)
})
</script>

<template>
  <div class="gate-page">
    <div class="gate-backdrop" aria-hidden="true"></div>
    <div class="gate-vignette" aria-hidden="true"></div>
    <div class="ember-glow ember-left" aria-hidden="true"></div>
    <div class="ember-glow ember-right" aria-hidden="true"></div>

    <main class="gate-stage">
      <header class="hero-lockup">
        <img
          src="/assets/taleweaving-hero-title.png"
          :alt="loginMessages.heroAlt"
          width="1128"
          height="895"
          fetchpriority="high"
          class="hero-emblem"
        />
        <div class="realm-subtitle-row">
          <span class="ornament-line ornament-left" aria-hidden="true"></span>
          <p class="realm-subtitle">{{ loginMessages.realmSubtitle }}</p>
          <span class="ornament-line ornament-right" aria-hidden="true"></span>
        </div>
      </header>

      <section class="portal-card" aria-labelledby="portal-title">
        <div class="card-heading-row">
          <span class="heading-flourish" aria-hidden="true"></span>
          <h1 id="portal-title" class="portal-title">{{ loginMessages.portalTitle }}</h1>
          <span class="heading-flourish heading-flourish-right" aria-hidden="true"></span>
        </div>

        <p class="portal-subtitle">
          {{ loginMessages.portalSubtitle }}
        </p>

        <div class="divider" aria-hidden="true">
          <span>{{ loginMessages.dividerLabel }}</span>
        </div>

        <div class="auth-box">
          <div ref="googleBtnContainer" class="google-btn-slot"></div>

          <p v-if="!isSdkReady && !errorMessage" class="status-hint">
            {{ loginMessages.loadingGateHint }}
          </p>

          <p v-if="isSigningIn" class="status-hint">
            {{ loginMessages.loadingGateHint }}
          </p>

          <p v-if="sessionExpired && !errorMessage" class="status-hint" role="status">
            {{ loginMessages.portalSubtitle }}
          </p>

          <p v-if="errorMessage" class="error-banner" role="alert">
            {{ errorMessage }}
          </p>

          <p class="lock-notice">
            {{ loginMessages.lockNotice }}
          </p>

          <button
            type="button"
            class="storybook-entry-btn"
            @click="void router.push({ name: 'storybook-library' })"
          >
            {{ storybookMessages.enterLibraryBtn }}
          </button>
        </div>
      </section>
    </main>

    <footer class="gate-footer">
      <span class="gate-version" :title="frontendVersionLabel">{{ frontendVersionLabel }}</span>
      <span class="gate-footer-dot" aria-hidden="true">·</span>
      <label for="gate-locale-select" class="visually-hidden">{{ storyMessages.localeSelectorLabel }}</label>
      <select
        id="gate-locale-select"
        class="gate-locale-select"
        :value="locale"
        :aria-label="storyMessages.localeSelectorLabel"
        @change="handleLocaleChange"
      >
        <option v-for="opt in localeOptions" :key="opt.code" :value="opt.code">
          🌐 {{ opt.label }}
        </option>
      </select>
    </footer>
  </div>
</template>

<style scoped>
.gate-page {
  position: relative;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: clamp(1rem, 2.4dvh, 1.6rem);
  padding: clamp(1rem, 3vw, 2rem);
  overflow-x: hidden;
  isolation: isolate;
}

.gate-backdrop {
  position: fixed;
  inset: 0;
  background: url('/assets/tavern-hero.jpg') center center / cover no-repeat;
  transform: scale(1.03);
  filter: saturate(0.94) contrast(1.06) brightness(0.62);
  z-index: -3;
}

.gate-vignette {
  position: fixed;
  inset: 0;
  background:
    radial-gradient(circle at 50% 34%, rgba(20, 14, 24, 0.16) 0%, rgba(10, 8, 13, 0.84) 76%),
    linear-gradient(180deg, rgba(11, 9, 14, 0.48) 0%, rgba(11, 9, 14, 0.9) 100%);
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

.gate-footer {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  opacity: 0.56;
  transition: opacity 0.2s ease;
}

.gate-footer:hover,
.gate-footer:focus-within {
  opacity: 1;
}

.gate-version {
  font-size: 0.76rem;
  font-variant-numeric: tabular-nums;
  color: rgba(236, 224, 200, 0.74);
}

.gate-footer-dot {
  font-size: 0.75rem;
  color: rgba(236, 224, 200, 0.45);
  user-select: none;
}

.gate-locale-select {
  min-block-size: 28px;
  padding: 0.28rem 0.72rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.28);
  background: rgba(16, 13, 22, 0.68);
  color: rgba(236, 224, 200, 0.88);
  font-size: 0.78rem;
  backdrop-filter: blur(8px);
  cursor: pointer;
  transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease;
}

.gate-locale-select:hover,
.gate-locale-select:focus-visible {
  border-color: var(--border-gold);
  background: rgba(20, 16, 28, 0.9);
  color: var(--text-parchment);
}

.gate-locale-select:focus-visible,
.storybook-entry-btn:focus-visible {
  outline: 2px solid var(--accent-gold);
  outline-offset: 2px;
}

.visually-hidden {
  position: absolute !important;
  clip-path: inset(50%) !important;
  overflow: hidden !important;
  width: 1px !important;
  height: 1px !important;
  margin: -1px !important;
  padding: 0 !important;
  border: 0 !important;
  white-space: nowrap !important;
}

.gate-stage {
  width: min(100%, 35rem);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: clamp(0.65rem, 1.8dvh, 1.15rem);
}

.hero-lockup {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  width: 100%;
}

.hero-emblem {
  display: block;
  width: clamp(14.5rem, 48vw, 22.5rem);
  height: auto;
  aspect-ratio: 1128 / 895;
  object-fit: contain;
  filter: drop-shadow(0 10px 26px rgba(0, 0, 0, 0.72));
  user-select: none;
}

.realm-subtitle-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  width: min(100%, 24rem);
  margin-top: -0.25rem;
}

.ornament-line {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(240, 201, 122, 0.75));
}

.ornament-right {
  background: linear-gradient(90deg, rgba(240, 201, 122, 0.75), transparent);
}

.realm-subtitle {
  margin: 0;
  font-family: var(--font-serif);
  font-size: clamp(0.95rem, 2.2vw, 1.15rem);
  font-weight: 600;
  letter-spacing: 0.22em;
  text-indent: 0.22em;
  color: #f6e7c3;
  text-shadow: 0 2px 12px rgba(0, 0, 0, 0.85);
}

.portal-card {
  position: relative;
  width: 100%;
  padding: clamp(1.65rem, 3.6vw, 2.35rem) clamp(1.35rem, 4vw, 2.5rem);
  border-radius: 1.15rem;
  background: linear-gradient(165deg, rgba(24, 19, 32, 0.86) 0%, rgba(14, 11, 19, 0.93) 100%);
  border: 1px solid var(--border-gold);
  box-shadow:
    0 28px 72px rgba(0, 0, 0, 0.74),
    inset 0 1px 0 rgba(240, 201, 122, 0.28),
    inset 0 0 0 1px rgba(240, 201, 122, 0.08),
    0 0 42px rgba(224, 178, 92, 0.08);
  backdrop-filter: blur(14px);
  text-align: center;
}

.card-heading-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.85rem;
  margin-bottom: 0.85rem;
}

.heading-flourish {
  width: clamp(1.5rem, 6vw, 2.75rem);
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--border-gold-strong));
}

.heading-flourish-right {
  background: linear-gradient(90deg, var(--border-gold-strong), transparent);
}

.portal-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: clamp(1.45rem, 3.5vw, 1.95rem);
  font-weight: 700;
  letter-spacing: 0.12em;
  color: var(--text-parchment);
  text-shadow: 0 4px 20px rgba(0, 0, 0, 0.65);
}

.portal-subtitle {
  margin: 0 auto 1.45rem;
  max-width: 27rem;
  font-size: 0.93rem;
  line-height: 1.7;
  color: var(--text-muted);
}

.divider {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  margin-bottom: 1.2rem;
  color: var(--accent-gold);
  font-size: 0.8rem;
  letter-spacing: 0.14em;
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
  gap: 0.85rem;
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
  font-size: 0.84rem;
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
  margin: 0.15rem 0 0;
  font-size: 0.79rem;
  color: rgba(182, 169, 148, 0.8);
}

.storybook-entry-btn {
  margin-top: 0.4rem;
  min-block-size: 36px;
  padding: 0.5rem 1.25rem;
  border-radius: 999px;
  border: 1px solid rgba(214, 168, 86, 0.38);
  background: rgba(224, 178, 92, 0.09);
  color: #f4e2bc;
  font-size: 0.84rem;
  cursor: pointer;
  transition: background-color 0.18s ease, border-color 0.18s ease;
}

.storybook-entry-btn:hover {
  background: rgba(224, 178, 92, 0.2);
  border-color: var(--border-gold-strong);
}
</style>
