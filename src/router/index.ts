import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '@/composables/useAuth'
import AdminInspectorView from '@/views/AdminInspectorView.vue'
import LoginGateView from '@/views/LoginGateView.vue'
import StorybookView from '@/views/StorybookView.vue'
import StoryStageView from '@/views/StoryStageView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'login',
      component: LoginGateView,
      meta: { guestOnly: true },
    },
    {
      path: '/story',
      name: 'story',
      component: StoryStageView,
      meta: { requiresAuth: true },
    },
    {
      path: '/tavern',
      redirect: { name: 'story' },
    },
    {
      path: '/tavern/:pathMatch(.*)*',
      redirect: () => ({ name: 'story' }),
    },
    {
      path: '/storybook',
      name: 'storybook-library',
      component: StorybookView,
      meta: { publicObserver: true },
    },
    {
      path: '/storybook/:entityType(character|npc)/:entityId',
      name: 'storybook-reader',
      component: StorybookView,
      meta: { publicObserver: true },
    },
    {
      path: '/admin',
      redirect: { name: 'admin-npcs' },
    },
    {
      path: '/admin/npcs',
      name: 'admin-npcs',
      component: AdminInspectorView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/npcs/:npcId',
      name: 'admin-npc-detail',
      component: AdminInspectorView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/creatures',
      name: 'admin-creatures',
      component: AdminInspectorView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/creatures/:npcId',
      name: 'admin-creature-detail',
      component: AdminInspectorView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/characters',
      name: 'admin-characters',
      component: AdminInspectorView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/admin/characters/:characterId',
      name: 'admin-character-detail',
      component: AdminInspectorView,
      meta: { requiresAuth: true, requiresAdmin: true },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

// Strict entry guard: unauthenticated visitors can NEVER enter /story
router.beforeEach(async (to) => {
  const { isAuthenticated, bootstrapSession } = useAuth()

  if ((to.meta.requiresAuth || to.meta.publicObserver) && !isAuthenticated.value && import.meta.env.MODE !== 'test') {
    await bootstrapSession()
  }

  if (to.meta.requiresAuth && !isAuthenticated.value) {
    return { name: 'login' }
  }
  if (to.meta.guestOnly && isAuthenticated.value) {
    return { name: 'story' }
  }
  return true
})

export default router
