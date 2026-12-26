<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { translateLocationDisplay } from '@/i18n/gameTerms'
import type { SupportedLocale } from '@/i18n/locales'
import { formatCompassBearing, getWorldMapMessages } from '@/i18n/worldMapMessages'
import type { TravelEstimateResponse, WorldMapLocation } from '@/types/rpg'

const props = defineProps<{
  open: boolean
  locale: SupportedLocale
  locations: WorldMapLocation[]
  loading?: boolean
  currentLocationId?: string
  currentLocationName?: string
  currentX: number
  currentY: number
  currentZ: number
  estimateFn?: (loc: WorldMapLocation) => Promise<TravelEstimateResponse | null>
}>()

const emit = defineEmits<{
  close: []
  confirmMove: [payload: { location: WorldMapLocation; sceneDescription?: string }]
  confirmCustomMove: [payload: { locationName: string; sceneDescription?: string }]
}>()

const msg = computed(() => getWorldMapMessages(props.locale))

const selectedGroupKey = ref<string | null>(null)
const selectedLocationId = ref<string | null>(null)
const estimating = ref(false)
const estimate = ref<TravelEstimateResponse | null>(null)
const sceneDescription = ref('')
const customDestination = ref('')

function isLocationAbsent(loc: WorldMapLocation): boolean {
  return loc.building_state === 'absent' || loc.lifecycle_status === 'not_built' || loc.status === 'absent'
}

function isLocationUnderConstruction(loc: WorldMapLocation): boolean {
  return (
    loc.building_state === 'under_construction' ||
    loc.lifecycle_status === 'under_construction' ||
    loc.status === 'under_construction'
  )
}

const visibleLocations = computed(() => props.locations.filter((loc) => !isLocationAbsent(loc)))

interface LocationCluster {
  key: string
  centerX: number
  centerY: number
  centerZ: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  floors: WorldMapLocation[]
}

const clusters = computed<LocationCluster[]>(() => {
  const groups: LocationCluster[] = []
  const sorted = [...visibleLocations.value].sort((a, b) => a.center_z - b.center_z || a.id.localeCompare(b.id))
  for (const loc of sorted) {
    const existing = groups.find(
      (g) =>
        Math.abs(g.centerX - loc.center_x) <= 12 &&
        Math.abs(g.centerY - loc.center_y) <= 12 &&
        g.floors.every((f) => Math.abs(f.center_z - loc.center_z) >= 2),
    )
    if (existing) {
      existing.floors.push(loc)
      existing.minX = Math.min(existing.minX, loc.min_x)
      existing.maxX = Math.max(existing.maxX, loc.max_x)
      existing.minY = Math.min(existing.minY, loc.min_y)
      existing.maxY = Math.max(existing.maxY, loc.max_y)
    } else {
      const baseKey = `${Math.round(loc.center_x)}:${Math.round(loc.center_y)}`
      const dupCount = groups.filter((g) => g.key === baseKey || g.key.startsWith(`${baseKey}#`)).length
      groups.push({
        key: dupCount === 0 ? baseKey : `${baseKey}#${dupCount}`,
        centerX: loc.center_x,
        centerY: loc.center_y,
        centerZ: loc.center_z,
        minX: loc.min_x,
        maxX: loc.max_x,
        minY: loc.min_y,
        maxY: loc.max_y,
        floors: [loc],
      })
    }
  }
  return groups
})

const mapBounds = computed(() => {
  const ptsX: number[] = [props.currentX]
  const ptsY: number[] = [props.currentY]
  for (const loc of visibleLocations.value) {
    ptsX.push(loc.min_x, loc.max_x, loc.center_x)
    ptsY.push(loc.min_y, loc.max_y, loc.center_y)
  }
  const minX = Math.min(...ptsX)
  const maxX = Math.max(...ptsX)
  const minY = Math.min(...ptsY)
  const maxY = Math.max(...ptsY)
  const spanX = Math.max(600, maxX - minX)
  const spanY = Math.max(450, maxY - minY)
  const padX = spanX * 0.14
  const padY = spanY * 0.14
  return {
    minX: minX - padX,
    maxX: maxX + padX,
    minY: minY - padY,
    maxY: maxY + padY,
  }
})

const VIEW_W = 800
const VIEW_H = 480
const PAD = 38

function toSvgX(worldX: number): number {
  const span = Math.max(1, mapBounds.value.maxX - mapBounds.value.minX)
  return PAD + ((worldX - mapBounds.value.minX) / span) * (VIEW_W - PAD * 2)
}

function toSvgY(worldY: number): number {
  const span = Math.max(1, mapBounds.value.maxY - mapBounds.value.minY)
  return PAD + (1 - (worldY - mapBounds.value.minY) / span) * (VIEW_H - PAD * 2)
}

function clusterBox(c: LocationCluster) {
  const rawLeft = toSvgX(c.minX)
  const rawRight = toSvgX(c.maxX)
  const rawTop = toSvgY(c.maxY)
  const rawBottom = toSvgY(c.minY)
  const cx = toSvgX(c.centerX)
  const cy = toSvgY(c.centerY)
  const width = Math.max(26, Math.abs(rawRight - rawLeft))
  const height = Math.max(24, Math.abs(rawBottom - rawTop))
  return {
    x: cx - width / 2,
    y: cy - height / 2,
    width,
    height,
    cx,
    cy,
  }
}

function effectiveTitle(loc: WorldMapLocation): string {
  const underBuild = isLocationUnderConstruction(loc)
  if (loc.tenancy?.name && !underBuild) {
    if (loc.tenancy.name === loc.name) {
      return translateLocationDisplay(loc.name, props.locale, loc.translations)
    }
    return loc.tenancy.name
  }
  const translated = loc.translations?.[props.locale]
  if (translated && translated.trim()) {
    return translated.trim()
  }
  if (loc.display_name && loc.display_name.trim()) {
    return loc.display_name.trim()
  }
  return translateLocationDisplay(loc.name, props.locale, loc.translations)
}

function effectiveSubtitle(loc: WorldMapLocation): string {
  const translated = loc.subtitle_translations?.[props.locale]
  if (translated && translated.trim()) {
    return translated.trim()
  }
  if (loc.display_subtitle && loc.display_subtitle.trim()) {
    return loc.display_subtitle.trim()
  }
  if (!loc.subtitle) return ''
  return loc.subtitle_translations?.en || loc.subtitle
}

function effectiveIcon(loc: WorldMapLocation): string {
  if (isLocationUnderConstruction(loc)) {
    return '🚧'
  }
  return loc.tenancy?.map_icon || loc.map_icon || '📍'
}

function floorLabel(loc: WorldMapLocation, idx: number): string {
  if (loc.subtitle && /^\d+F/i.test(loc.subtitle.trim())) {
    return loc.subtitle.trim().split(/\s+/)[0] || `${idx + 1}F`
  }
  if (loc.center_z >= 4) {
    const floorNum = Math.floor(loc.center_z / 4) + 1
    return `${floorNum}F`
  }
  return idx === 0 ? '1F' : `${idx + 1}F`
}

function primaryFloorForCluster(c: LocationCluster): WorldMapLocation {
  const matchCurrent = c.floors.find(
    (f) =>
      (props.currentLocationId && f.id === props.currentLocationId) ||
      (props.currentLocationName && f.name === props.currentLocationName && Math.abs(f.center_z - props.currentZ) <= 2),
  )
  return matchCurrent || c.floors[0]!
}

const activeCluster = computed(() => clusters.value.find((c) => c.key === selectedGroupKey.value) ?? null)

const selectedLocation = computed(
  () => visibleLocations.value.find((l) => l.id === selectedLocationId.value) ?? null,
)

function isCurrentLocation(loc: WorldMapLocation): boolean {
  if (props.currentLocationId && loc.id === props.currentLocationId) return true
  if (props.currentLocationName && loc.name === props.currentLocationName) return true
  return false
}

async function selectLocation(loc: WorldMapLocation, clusterKey: string): Promise<void> {
  selectedGroupKey.value = clusterKey
  selectedLocationId.value = loc.id
  estimate.value = null
  if (isCurrentLocation(loc)) {
    return
  }
  estimating.value = true
  try {
    if (props.estimateFn) {
      const res = await props.estimateFn(loc)
      if (res) {
        estimate.value = res
        return
      }
    }
    const dx = loc.center_x - props.currentX
    const dy = loc.center_y - props.currentY
    const dz = loc.center_z - props.currentZ
    const dist = Math.hypot(dx, dy, dz)
    const mins = dist <= 10 ? 0 : Math.max(1, Math.round(dist / 80))
    estimate.value = {
      distance_meters: dist,
      travel_minutes: mins,
      effective_mode: 'walk',
      duration_label: formatDurationNatural(mins),
    }
  } finally {
    estimating.value = false
  }
}

function selectCluster(c: LocationCluster): void {
  const target = primaryFloorForCluster(c)
  void selectLocation(target, c.key)
}

function formatDurationNatural(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes))
  if (mins === 0) {
    return props.locale.startsWith('zh') ? '片刻即達' : 'A few steps away'
  }
  const days = Math.floor(mins / 1440)
  const hours = Math.floor((mins % 1440) / 60)
  const remMins = mins % 60
  if (props.locale.startsWith('zh')) {
    const parts: string[] = []
    if (days > 0) parts.push(`${days} 天`)
    if (hours > 0) parts.push(`${hours} 小時`)
    if (remMins > 0 && days === 0) parts.push(`${remMins} 分鐘`)
    return `約 ${parts.join(' ')}`
  }
  const parts: string[] = []
  if (days > 0) parts.push(`${days}d`)
  if (hours > 0) parts.push(`${hours}h`)
  if (remMins > 0 && days === 0) parts.push(`${remMins}m`)
  return `~${parts.join(' ')}`
}

const resolvedModeLabel = computed(() => {
  const mode = estimate.value?.effective_mode || 'walk'
  return msg.value.modeLabels[mode] || estimate.value?.mode_label || msg.value.modeLabels.walk || mode
})

const resolvedDurationLabel = computed(() => {
  if (!estimate.value) return ''
  return estimate.value.duration_label || formatDurationNatural(estimate.value.travel_minutes)
})

function handleConfirmMove(): void {
  if (!selectedLocation.value || isCurrentLocation(selectedLocation.value)) return
  emit('confirmMove', {
    location: selectedLocation.value,
    sceneDescription: sceneDescription.value.trim() || undefined,
  })
  sceneDescription.value = ''
}

function handleConfirmCustom(): void {
  const name = customDestination.value.trim()
  if (!name) return
  emit('confirmCustomMove', {
    locationName: name,
    sceneDescription: sceneDescription.value.trim() || undefined,
  })
  customDestination.value = ''
  sceneDescription.value = ''
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      selectedGroupKey.value = null
      selectedLocationId.value = null
      estimate.value = null
      sceneDescription.value = ''
      customDestination.value = ''
    }
  },
)
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="parchment-map-backdrop"
      role="dialog"
      aria-modal="true"
      :aria-label="msg.atlasTitle"
      @click.self="emit('close')"
    >
      <div class="parchment-map-sheet">
        <header class="parchment-map-head">
          <div>
            <h2 class="parchment-map-title">{{ msg.atlasTitle }}</h2>
            <p class="parchment-map-subtitle">{{ msg.atlasSubtitle }}</p>
          </div>
          <button type="button" class="parchment-close-btn" :aria-label="msg.closeAtlasAria" @click="emit('close')">
            ✕
          </button>
        </header>

        <div class="parchment-map-body">
          <div class="parchment-canvas-wrap">
            <div v-if="loading && visibleLocations.length === 0" class="parchment-empty-state">
              {{ msg.loadingAtlas }}
            </div>
            <div v-else-if="visibleLocations.length === 0" class="parchment-empty-state">
              {{ msg.emptyAtlas }}
            </div>
            <svg
              v-else
              class="parchment-svg"
              :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`"
              role="img"
              :aria-label="msg.atlasTitle"
            >
              <defs>
                <radialGradient id="parchmentGlow" cx="50%" cy="48%" r="65%">
                  <stop offset="0%" stop-color="#f7ebd2" />
                  <stop offset="70%" stop-color="#ebd6af" />
                  <stop offset="100%" stop-color="#d8bc8b" />
                </radialGradient>
              </defs>
              <rect x="0" y="0" :width="VIEW_W" :height="VIEW_H" rx="14" fill="url(#parchmentGlow)" stroke="#9b7748" stroke-width="2" />
              <rect x="10" y="10" :width="VIEW_W - 20" :height="VIEW_H - 20" rx="10" fill="none" stroke="#8a6539" stroke-opacity="0.35" stroke-dasharray="6 4" />

              <!-- Compass Rose -->
              <g transform="translate(744, 52)" opacity="0.82">
                <circle cx="0" cy="0" r="22" fill="#f3e2be" stroke="#6f4e2a" stroke-width="1.2" />
                <path d="M 0 -17 L 5 0 L 0 -5 L -5 0 Z" fill="#7c2f1d" />
                <path d="M 0 17 L 4 0 L 0 4 L -4 0 Z" fill="#6f4e2a" />
                <text x="0" y="-25" text-anchor="middle" font-size="11" font-weight="700" fill="#4b3218">{{ msg.bearingNorth }}</text>
                <text x="0" y="34" text-anchor="middle" font-size="10" fill="#6b4b29">{{ msg.bearingSouth }}</text>
                <text x="-29" y="4" text-anchor="middle" font-size="10" fill="#6b4b29">{{ msg.bearingWest }}</text>
                <text x="29" y="4" text-anchor="middle" font-size="10" fill="#6b4b29">{{ msg.bearingEast }}</text>
              </g>

              <!-- Charted Landmarks & Footprints -->
              <g
                v-for="cluster in clusters"
                :key="cluster.key"
                class="parchment-node-group"
                :data-cluster-key="cluster.key"
                style="cursor: pointer"
                @click="selectCluster(cluster)"
              >
                <rect
                  :x="clusterBox(cluster).x"
                  :y="clusterBox(cluster).y"
                  :width="clusterBox(cluster).width"
                  :height="clusterBox(cluster).height"
                  rx="6"
                  :fill="selectedGroupKey === cluster.key ? 'rgba(139, 77, 36, 0.24)' : 'rgba(122, 85, 42, 0.11)'"
                  :stroke="
                    cluster.floors.some((f) => isCurrentLocation(f))
                      ? '#7f2414'
                      : selectedGroupKey === cluster.key
                        ? '#5c3614'
                        : '#8b683b'
                  "
                  :stroke-width="selectedGroupKey === cluster.key || cluster.floors.some((f) => isCurrentLocation(f)) ? 2.2 : 1.1"
                  :stroke-dasharray="isLocationUnderConstruction(primaryFloorForCluster(cluster)) ? '4 3' : undefined"
                />
                <text
                  :x="clusterBox(cluster).cx"
                  :y="clusterBox(cluster).cy + 5"
                  text-anchor="middle"
                  font-size="18"
                >
                  {{ effectiveIcon(primaryFloorForCluster(cluster)) }}
                </text>
                <text
                  :x="clusterBox(cluster).cx"
                  :y="clusterBox(cluster).y + clusterBox(cluster).height + 14"
                  text-anchor="middle"
                  font-size="11.5"
                  font-weight="600"
                  fill="#3b2511"
                >
                  {{ effectiveTitle(primaryFloorForCluster(cluster)) }}
                </text>
              </g>

              <!-- Current Traveler Marker -->
              <g :transform="`translate(${toSvgX(currentX)}, ${toSvgY(currentY)})`" pointer-events="none">
                <circle cx="0" cy="0" r="7" fill="#9c2c18" stroke="#fdf5e4" stroke-width="2" />
              </g>
            </svg>
          </div>

          <aside class="parchment-detail-pane">
            <!-- Floor Tabs for Multi-Floor Buildings -->
            <div v-if="activeCluster && activeCluster.floors.length > 1" class="parchment-floor-tabs" role="tablist">
              <span class="parchment-floor-label">{{ msg.floorTabPrefix }}</span>
              <button
                v-for="(fl, idx) in activeCluster.floors"
                :key="fl.id"
                type="button"
                role="tab"
                class="parchment-floor-tab"
                :aria-selected="selectedLocation?.id === fl.id"
                :class="{ active: selectedLocation?.id === fl.id }"
                @click="selectLocation(fl, activeCluster.key)"
              >
                {{ floorLabel(fl, idx) }}
              </button>
            </div>

            <div v-if="selectedLocation" class="parchment-reckoning-card">
              <div class="parchment-dest-header">
                <span class="parchment-dest-icon">{{ effectiveIcon(selectedLocation) }}</span>
                <div>
                  <h3 class="parchment-dest-name">{{ effectiveTitle(selectedLocation) }}</h3>
                  <p v-if="effectiveSubtitle(selectedLocation)" class="parchment-dest-sub">
                    {{ effectiveSubtitle(selectedLocation) }}
                  </p>
                </div>
                <span v-if="isLocationUnderConstruction(selectedLocation)" class="parchment-status-pill is-build">
                  {{ msg.underConstructionBadge }}
                </span>
                <span v-else-if="isCurrentLocation(selectedLocation)" class="parchment-status-pill is-here">
                  {{ msg.currentLocationBadge }}
                </span>
              </div>

              <template v-if="!isCurrentLocation(selectedLocation)">
                <p class="parchment-estimate-heading">{{ msg.travelEstimateHeading }}</p>
                <p v-if="estimating" class="parchment-estimate-loading">{{ msg.estimatingRoute }}</p>
                <dl v-else-if="estimate" class="parchment-estimate-facts">
                  <div>
                    <dt>{{ msg.estimatedTimeLabel }}</dt>
                    <dd>{{ resolvedDurationLabel }}</dd>
                  </div>
                  <div>
                    <dt>{{ msg.travelModeLabel }}</dt>
                    <dd>{{ resolvedModeLabel }}</dd>
                  </div>
                  <div>
                    <dt>{{ msg.bearingNorth }}/{{ msg.bearingEast }}</dt>
                    <dd>{{ formatCompassBearing(selectedLocation.center_x - currentX, selectedLocation.center_y - currentY, msg) }}</dd>
                  </div>
                </dl>
                <p v-if="estimate?.will_exhaust_sprint" class="parchment-travel-note">
                  🐎 {{ msg.sprintExhaustNote }}
                </p>
                <p v-if="estimate?.needs_overnight_camp" class="parchment-travel-note">
                  ⛺ {{ msg.overnightNote }}
                </p>

                <label class="parchment-desc-label">
                  <span>{{ msg.sceneDescLabel }}</span>
                  <textarea
                    v-model="sceneDescription"
                    rows="2"
                    class="parchment-textarea"
                    :placeholder="msg.sceneDescPlaceholder"
                  />
                </label>

                <div class="parchment-actions">
                  <button type="button" class="parchment-btn-confirm" @click="handleConfirmMove">
                    {{ msg.confirmMoveBtn }}
                  </button>
                  <button type="button" class="parchment-btn-cancel" @click="selectedLocationId = null">
                    {{ msg.cancelMoveBtn }}
                  </button>
                </div>
              </template>
            </div>

            <p v-else class="parchment-select-hint">{{ msg.selectDestinationHint }}</p>

            <form class="parchment-custom-form" @submit.prevent="handleConfirmCustom">
              <span class="parchment-custom-label">{{ msg.customRouteLabel }}</span>
              <input
                v-model="customDestination"
                type="text"
                class="parchment-input"
                :placeholder="msg.customRouteLabel"
              />
              <textarea
                v-model="sceneDescription"
                rows="2"
                class="parchment-textarea"
                :placeholder="msg.sceneDescPlaceholder"
              />
              <button type="submit" class="parchment-btn-confirm" :disabled="!customDestination.trim()">
                {{ msg.confirmMoveBtn }}
              </button>
            </form>
          </aside>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.parchment-map-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background: rgba(18, 12, 7, 0.72);
  backdrop-filter: blur(4px);
}
.parchment-map-sheet {
  width: min(1040px, 96vw);
  max-height: 92vh;
  overflow-y: auto;
  border-radius: 16px;
  border: 2px solid #9e7a48;
  background: linear-gradient(160deg, #f3e4c3 0%, #e7cf9e 100%);
  color: #3a2614;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
  padding: 1.1rem 1.25rem;
}
.parchment-map-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  border-bottom: 1px solid rgba(112, 78, 39, 0.25);
  padding-bottom: 0.7rem;
  margin-bottom: 0.9rem;
}
.parchment-map-title {
  margin: 0;
  font-size: 1.18rem;
  color: #3b2410;
}
.parchment-map-subtitle {
  margin: 0.2rem 0 0;
  font-size: 0.85rem;
  color: #634324;
}
.parchment-close-btn {
  border: 1px solid #8c693b;
  background: rgba(255, 248, 232, 0.75);
  color: #4a2f15;
  border-radius: 8px;
  padding: 0.3rem 0.6rem;
  cursor: pointer;
}
.parchment-map-body {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(260px, 1fr);
  gap: 1rem;
}
.parchment-canvas-wrap {
  min-height: 360px;
}
.parchment-svg {
  width: 100%;
  height: auto;
  display: block;
  border-radius: 12px;
}
.parchment-empty-state {
  padding: 3rem 1rem;
  text-align: center;
  color: #6a4a2a;
}
.parchment-detail-pane {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.parchment-floor-tabs {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
}
.parchment-floor-label {
  font-size: 0.8rem;
  font-weight: 700;
  color: #5c3e1e;
}
.parchment-floor-tab {
  border: 1px solid #8f6b3e;
  background: rgba(255, 250, 238, 0.7);
  color: #3f2812;
  border-radius: 6px;
  padding: 0.25rem 0.55rem;
  font-size: 0.8rem;
  cursor: pointer;
}
.parchment-floor-tab.active {
  background: #6c411c;
  color: #fdf5e4;
}
.parchment-reckoning-card {
  background: rgba(255, 249, 235, 0.78);
  border: 1px solid rgba(139, 102, 56, 0.45);
  border-radius: 12px;
  padding: 0.8rem;
}
.parchment-dest-header {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
}
.parchment-dest-icon {
  font-size: 1.4rem;
}
.parchment-dest-name {
  margin: 0;
  font-size: 1rem;
  color: #38220f;
}
.parchment-dest-sub {
  margin: 0.15rem 0 0;
  font-size: 0.8rem;
  color: #6b4c2c;
}
.parchment-status-pill {
  margin-left: auto;
  font-size: 0.72rem;
  padding: 0.15rem 0.45rem;
  border-radius: 999px;
  font-weight: 600;
}
.parchment-status-pill.is-here {
  background: #7c2d12;
  color: #fef3c7;
}
.parchment-status-pill.is-build {
  background: #d97706;
  color: #fffbeb;
}
.parchment-estimate-heading {
  margin: 0.65rem 0 0.35rem;
  font-size: 0.82rem;
  font-weight: 700;
  color: #5b3b1b;
}
.parchment-estimate-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.4rem 0.7rem;
  margin: 0 0 0.5rem;
}
.parchment-estimate-facts dt {
  font-size: 0.72rem;
  color: #715130;
}
.parchment-estimate-facts dd {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 600;
  color: #2f1c0b;
}
.parchment-travel-note {
  margin: 0.3rem 0;
  font-size: 0.78rem;
  color: #78350f;
}
.parchment-desc-label,
.parchment-custom-label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.78rem;
  font-weight: 600;
  color: #573a1d;
  margin-top: 0.45rem;
}
.parchment-input,
.parchment-textarea {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid #9d794a;
  border-radius: 8px;
  padding: 0.42rem 0.55rem;
  background: #fdf8ec;
  color: #36220f;
  font-size: 0.84rem;
}
.parchment-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.65rem;
}
.parchment-btn-confirm {
  flex: 1;
  border: none;
  border-radius: 8px;
  padding: 0.48rem 0.8rem;
  background: #6f3b16;
  color: #fdf5e4;
  font-weight: 600;
  cursor: pointer;
}
.parchment-btn-confirm:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.parchment-btn-cancel {
  border: 1px solid #8c693b;
  border-radius: 8px;
  padding: 0.48rem 0.75rem;
  background: transparent;
  color: #4f3318;
  cursor: pointer;
}
.parchment-select-hint,
.parchment-estimate-loading {
  margin: 0;
  font-size: 0.84rem;
  color: #6a4a2a;
}
.parchment-custom-form {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  border-top: 1px dashed rgba(122, 86, 44, 0.35);
  padding-top: 0.65rem;
}
@media (max-width: 780px) {
  .parchment-map-body {
    grid-template-columns: 1fr;
  }
}
</style>
