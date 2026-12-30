import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

function createFakeJwt(sub: string, name: string): string {
  const encode = (obj: object) => {
    const json = JSON.stringify(obj)
    const bytes = new TextEncoder().encode(json)
    let bin = ''
    for (const b of bytes) bin += String.fromCharCode(b)
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
  }
  return `${encode({ alg: 'RS256' })}.${encode({ sub, name, email: `${sub}@example.com`, exp: Math.floor(Date.now() / 1000) + 3600 })}.sig`
}

describe('vue-router /story & /tavern compatibility redirects', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.resetModules()
  })

  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('blocks unauthenticated access to /story and /tavern redirects, allowing public /storybook', async () => {
    const { default: router } = await import('@/router')

    await router.push('/story')
    await router.isReady()
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.path).toBe('/')

    await router.push('/tavern')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.path).toBe('/')

    await router.push('/storybook')
    expect(router.currentRoute.value.name).toBe('storybook-library')
    expect(router.currentRoute.value.path).toBe('/storybook')
  }, 15000)

  it('routes authenticated users to /story and redirects /tavern and /tavern/* to /story', async () => {
    const jwt = createFakeJwt('sub-router-1', 'Arthur')
    sessionStorage.setItem(
      'azurlane_rpg_adventurer_session_v1',
      JSON.stringify({ sub: 'sub-router-1', name: 'Arthur', email: 'a@example.com', picture: '', idToken: jwt }),
    )

    const { useAuth } = await import('@/composables/useAuth')
    useAuth().loginWithGoogleCredential(jwt)
    const { default: router } = await import('@/router')

    await router.push('/')
    await router.isReady()
    expect(router.currentRoute.value.name).toBe('story')
    expect(router.currentRoute.value.path).toBe('/story')

    await router.push('/tavern')
    expect(router.currentRoute.value.name).toBe('story')
    expect(router.currentRoute.value.path).toBe('/story')

    await router.push('/tavern/legacy-room')
    expect(router.currentRoute.value.name).toBe('story')
    expect(router.currentRoute.value.path).toBe('/story')

    await router.push('/admin')
    expect(router.currentRoute.value.name).toBe('admin-npcs')
    expect(router.currentRoute.value.path).toBe('/admin/npcs')
  }, 15000)
})
