import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import LoginGateView from '@/views/LoginGateView.vue'

const pushMock = vi.fn()

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: pushMock }),
}))

function mockNavigatorLanguage(languages: string[]) {
  Object.defineProperty(window.navigator, 'languages', {
    configurable: true,
    value: languages,
  })
  Object.defineProperty(window.navigator, 'language', {
    configurable: true,
    value: languages[0] ?? '',
  })
}

describe('LoginGateView hero lockup, 11-locale detection, and immersive copy', () => {
  beforeEach(() => {
    localStorage.clear()
    pushMock.mockReset()
    vi.unstubAllEnvs()
    delete window.google
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    delete window.google
  })

  it('renders STYLE 2 hero emblem, pure-text subtitle, and zh-TW immersive copy when browser prefers zh-TW', async () => {
    mockNavigatorLanguage(['zh-TW', 'en'])
    const initializeMock = vi.fn()
    const renderButtonMock = vi.fn()
    window.google = {
      accounts: {
        id: {
          initialize: initializeMock,
          renderButton: renderButtonMock,
          disableAutoSelect: vi.fn(),
        },
      },
    }
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '123456-test.apps.googleusercontent.com')

    const wrapper = mount(LoginGateView)
    await flushPromises()

    expect(document.documentElement.lang).toBe('zh-TW')
    expect(document.title).toContain('Taleweaving')

    const heroImg = wrapper.find('img.hero-emblem')
    expect(heroImg.exists()).toBe(true)
    expect(heroImg.attributes('src')).toBe('/assets/taleweaving-hero-title.png')
    expect(heroImg.attributes('alt')).toBe('Taleweaving')

    expect(wrapper.find('.realm-subtitle').text()).toBe('劍與魔法之境')
    expect(wrapper.find('#portal-title').text()).toBe('推開世界之門')
    expect(wrapper.find('.feature-pills').exists()).toBe(false)
    expect(wrapper.find('.storybook-entry-btn').text()).toBe('📖 冒險回憶錄')
    expect(wrapper.find('footer.gate-footer #gate-locale-select').exists()).toBe(true)

    // Must never contain legacy rule-breaking, guild, observer, or out-of-world wording
    expect(wrapper.text()).not.toContain('冒險者公會')
    expect(wrapper.text()).not.toContain('星歷動態酒館')
    expect(wrapper.text()).not.toContain('觀察者')
    expect(wrapper.text()).not.toContain('免登入可讀')
    expect(wrapper.text()).not.toContain('自由混搭身份卡')
    expect(wrapper.text()).not.toContain('AI 冒險夥伴')
    expect(wrapper.text()).not.toContain('即時串流')

    expect(initializeMock).toHaveBeenCalledTimes(1)
    expect(renderButtonMock).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ locale: 'zh_TW' }),
    )

    // Verify Google credential callback exchanges token via /v1/auth/google and navigates to /story
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            authenticated: true,
            is_admin: false,
            auth_mode: 'app_jwt',
            access_token: 'app.jwt.token',
            user: { sub: 'sub-login', name: 'Arthur', email: 'a@example.com', picture: '' },
          }),
          { status: 200 },
        ),
    )
    vi.stubGlobal('fetch', fetchMock)
    const initConfig = initializeMock.mock.calls[0]?.[0] as { callback?: (res: { credential: string }) => Promise<void> | void } | undefined
    const encode = (obj: object) => btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
    const fakeJwt = `${encode({ alg: 'RS256' })}.${encode({ sub: 'sub-login', name: 'Arthur', email: 'a@example.com', exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`
    await initConfig?.callback?.({ credential: fakeJwt })
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/v1\/auth\/google$/),
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    )
    expect(pushMock).toHaveBeenCalledWith({ name: 'story' })
  })

  it('switches to Japanese and passes ja locale to Google Sign-In', async () => {
    mockNavigatorLanguage(['ja-JP'])
    const renderButtonMock = vi.fn()
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn(),
          renderButton: renderButtonMock,
          disableAutoSelect: vi.fn(),
        },
      },
    }
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '123456-test.apps.googleusercontent.com')

    const wrapper = mount(LoginGateView)
    await flushPromises()

    expect(document.documentElement.lang).toBe('ja')
    expect(wrapper.find('.realm-subtitle').text()).toBe('剣と魔法の境界')
    expect(wrapper.find('#portal-title').text()).toBe('世界の扉を開く')
    expect(renderButtonMock).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ locale: 'ja' }),
    )
  })

  it('falls back to English (en) for unsupported browser languages and hides internal env names on error', async () => {
    mockNavigatorLanguage(['ar-SA'])
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '')

    const wrapper = mount(LoginGateView)
    await flushPromises()

    expect(document.documentElement.lang).toBe('en')
    expect(wrapper.find('.realm-subtitle').text()).toBe('Realm of Swords & Magic')
    expect(wrapper.find('#portal-title').text()).toBe("Open the World's Door")
    expect(wrapper.find('.storybook-entry-btn').text()).toBe('📖 Adventure Memoirs')

    const errorBanner = wrapper.find('[role="alert"]')
    expect(errorBanner.exists()).toBe(true)
    expect(errorBanner.text()).not.toContain('VITE_GOOGLE_CLIENT_ID')
  })

  it('allows manual language switching on login gate and persists choice', async () => {
    mockNavigatorLanguage(['en-US'])
    const renderButtonMock = vi.fn()
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn(),
          renderButton: renderButtonMock,
          disableAutoSelect: vi.fn(),
        },
      },
    }
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '123456-test.apps.googleusercontent.com')

    const wrapper = mount(LoginGateView)
    await flushPromises()

    expect(wrapper.find('#portal-title').text()).toBe("Open the World's Door")

    await wrapper.find('footer.gate-footer #gate-locale-select').setValue('ko')
    await flushPromises()

    expect(document.documentElement.lang).toBe('ko')
    expect(localStorage.getItem('taleweaving_locale')).toBe('ko')
    expect(wrapper.find('#portal-title').text()).toBe('세계의 문을 열다')
    expect(renderButtonMock).toHaveBeenLastCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ locale: 'ko' }),
    )
  })

  it('migrates legacy storing_locale localStorage key to taleweaving_locale', async () => {
    localStorage.setItem('storing_locale', 'fr')
    const { loadStoredLocale, LOCALE_STORAGE_KEY } = await import('@/composables/useLocale')

    expect(LOCALE_STORAGE_KEY).toBe('taleweaving_locale')
    expect(loadStoredLocale()).toBe('fr')
    expect(localStorage.getItem('taleweaving_locale')).toBe('fr')
    expect(localStorage.getItem('storing_locale')).toBeNull()
  })
})
