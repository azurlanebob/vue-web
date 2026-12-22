import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '@/composables/useAuth'
import LoginGateView from '@/views/LoginGateView.vue'
import StorybookView from '@/views/StorybookView.vue'
import TavernLobbyView from '@/views/TavernLobbyView.vue'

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
      path: '/tavern',
      name: 'tavern',
      component: TavernLobbyView,
      meta: { requiresAuth: true },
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
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

// Strict entry guard: unauthenticated visitors can NEVER enter /tavern
router.beforeEach((to) => {
  const { isAuthenticated } = useAuth()

  if (to.meta.requiresAuth && !isAuthenticated.value) {
    return { name: 'login' }
  }
  if (to.meta.guestOnly && isAuthenticated.value) {
    return { name: 'tavern' }
  }
  return true
})

export default router
