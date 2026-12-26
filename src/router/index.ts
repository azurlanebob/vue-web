import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '@/composables/useAuth'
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
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

// Strict entry guard: unauthenticated visitors can NEVER enter /story
router.beforeEach((to) => {
  const { isAuthenticated } = useAuth()

  if (to.meta.requiresAuth && !isAuthenticated.value) {
    return { name: 'login' }
  }
  if (to.meta.guestOnly && isAuthenticated.value) {
    return { name: 'story' }
  }
  return true
})

export default router
