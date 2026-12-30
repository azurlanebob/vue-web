<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AdventurerGuideWidget from '@/components/AdventurerGuideWidget.vue'

const route = useRoute()

const showAdventurerGuide = computed(
  () => !route.meta.requiresAdmin && !route.path.startsWith('/admin'),
)
</script>

<template>
  <RouterView />
  <AdventurerGuideWidget v-if="showAdventurerGuide" />
</template>
