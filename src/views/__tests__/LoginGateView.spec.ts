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
    expect(document.title).toContain('Storing')

    const heroImg = wrapper.find('img.hero-emblem')
    expect(heroImg.exists()).toBe(true)
    expect(heroImg.attributes('src')).toBe('/assets/storing-hero-title.png')
    expect(heroImg.attributes('alt')).toBe('STORING')

    expect(wrapper.find('.realm-subtitle').text()).toBe('劍與魔法之境')
    expect(wrapper.find('#guild-title').text()).toBe('冒險者公會')
    expect(wrapper.text()).toContain('不滅故事履歷')
    expect(wrapper.text()).toContain('NPC 獨立認知')
    expect(wrapper.text()).toContain('星歷動態酒館')

    // Must never contain legacy rule-breaking or out-of-world wording
    expect(wrapper.text()).not.toContain('自由混搭身份卡')
    expect(wrapper.text()).not.toContain('AI 冒險夥伴')
    expect(wrapper.text()).not.toContain('即時串流')

    expect(initializeMock).toHaveBeenCalledTimes(1)
    expect(renderButtonMock).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ locale: 'zh_TW' }),
    )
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
    expect(wrapper.find('#guild-title').text()).toBe('冒険者ギルド')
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
    expect(wrapper.find('#guild-title').text()).toBe("Adventurers' Guild")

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

    expect(wrapper.find('#guild-title').text()).toBe("Adventurers' Guild")

    await wrapper.find('#gate-locale-select').setValue('ko')
    await flushPromises()

    expect(document.documentElement.lang).toBe('ko')
    expect(localStorage.getItem('storing_locale')).toBe('ko')
    expect(wrapper.find('#guild-title').text()).toBe('모험가 길드')
    expect(renderButtonMock).toHaveBeenLastCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ locale: 'ko' }),
    )
  })
})
