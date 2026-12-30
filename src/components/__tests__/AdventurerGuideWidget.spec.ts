import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '@/App.vue'
import AdventurerGuideWidget from '@/components/AdventurerGuideWidget.vue'
import {
  GUIDE_MESSAGES,
  PLAYER_HANDBOOK_URL,
  TAVERN_GUIDE_URL,
} from '@/i18n/guideMessages'
import { SUPPORTED_LOCALES } from '@/i18n/locales'

function createTestRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'login', component: { template: '<div>login</div>' } },
      { path: '/story', name: 'story', component: { template: '<div>story</div>' } },
      { path: '/storybook', name: 'storybook', component: { template: '<div>storybook</div>' } },
      {
        path: '/admin/npcs',
        name: 'admin-npcs',
        component: { template: '<div>admin</div>' },
        meta: { requiresAdmin: true },
      },
    ],
  })
}

describe('AdventurerGuideWidget & App integration', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('provides zero-jargon guide translations for all 11 supported locales', () => {
    for (const locale of SUPPORTED_LOCALES) {
      const msg = GUIDE_MESSAGES[locale]
      expect(msg).toBeDefined()
      expect(msg.buttonLabel.length).toBeGreaterThan(0)
      expect(msg.menuTitle.length).toBeGreaterThan(0)
      expect(msg.tavernGuideTitle.length).toBeGreaterThan(0)
      expect(msg.handbookTitle.length).toBeGreaterThan(0)
      expect(msg.dismissReminder.length).toBeGreaterThan(0)
      const combined = `${msg.buttonLabel} ${msg.menuTitle} ${msg.tavernGuideTitle} ${msg.tavernGuideDesc} ${msg.handbookTitle} ${msg.handbookDesc} ${msg.dismissReminder}`
      expect(combined).not.toMatch(/\b(NotebookLM|API|VitePress)\b|docs\.azurlane\.uk/i)
    }
  })

  it('glows by default, pauses while open, and persists dismiss state in localStorage', async () => {
    const wrapper = mount(AdventurerGuideWidget)
    const trigger = wrapper.get('[data-testid="adventurer-guide-trigger"]')

    expect(trigger.classes()).toContain('is-highlighted')

    // Opening pauses glow while reading; closing without checking restores it
    await trigger.trigger('click')
    expect(trigger.classes()).not.toContain('is-highlighted')
    await trigger.trigger('click')
    expect(trigger.classes()).toContain('is-highlighted')

    // Checking dismiss checkbox persists and turns off highlight
    await trigger.trigger('click')
    const checkbox = wrapper.get('#adventurer-guide-dismiss-checkbox')
    await checkbox.setValue(true)
    expect(localStorage.getItem('taleweaving_adventurer_guide_dismissed')).toBe('1')

    await trigger.trigger('click')
    expect(trigger.classes()).not.toContain('is-highlighted')
    wrapper.unmount()

    // Remount preserves dismissed state; unchecking restores glow
    const wrapper2 = mount(AdventurerGuideWidget)
    const trigger2 = wrapper2.get('[data-testid="adventurer-guide-trigger"]')
    expect(trigger2.classes()).not.toContain('is-highlighted')
    await trigger2.trigger('click')
    await wrapper2.get('#adventurer-guide-dismiss-checkbox').setValue(false)
    expect(localStorage.getItem('taleweaving_adventurer_guide_dismissed')).toBeNull()
    await trigger2.trigger('click')
    expect(trigger2.classes()).toContain('is-highlighted')
    wrapper2.unmount()
  })

  it('toggles popover menu and exposes both external links with safe attributes', async () => {
    const wrapper = mount(AdventurerGuideWidget)
    const trigger = wrapper.get('[data-testid="adventurer-guide-trigger"]')

    expect(trigger.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)

    await trigger.trigger('click')
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(wrapper.find('[role="menu"]').exists()).toBe(true)

    const tavernLink = wrapper.get('[data-testid="guide-link-tavern"]')
    expect(tavernLink.attributes('href')).toBe(TAVERN_GUIDE_URL)
    expect(tavernLink.attributes('target')).toBe('_blank')
    expect(tavernLink.attributes('rel')).toBe('noopener noreferrer')

    const handbookLink = wrapper.get('[data-testid="guide-link-handbook"]')
    expect(handbookLink.attributes('href')).toBe(PLAYER_HANDBOOK_URL)
    expect(handbookLink.attributes('target')).toBe('_blank')
    expect(handbookLink.attributes('rel')).toBe('noopener noreferrer')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[role="menu"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders on all player-facing routes and hides on /admin routes', async () => {
    const router = createTestRouter()
    await router.push('/')
    await router.isReady()

    const wrapper = mount(App, {
      global: { plugins: [router] },
    })

    expect(wrapper.find('[data-testid="adventurer-guide-trigger"]').exists()).toBe(true)

    await router.push('/story')
    expect(wrapper.find('[data-testid="adventurer-guide-trigger"]').exists()).toBe(true)

    await router.push('/storybook')
    expect(wrapper.find('[data-testid="adventurer-guide-trigger"]').exists()).toBe(true)

    await router.push('/admin/npcs')
    expect(wrapper.find('[data-testid="adventurer-guide-trigger"]').exists()).toBe(false)

    wrapper.unmount()
  })
})
