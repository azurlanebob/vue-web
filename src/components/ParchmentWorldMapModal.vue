<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { translateLocationDisplay } from '@/i18n/gameTerms'
import type { SupportedLocale } from '@/i18n/locales'
import { formatCompassBearing, getWorldMapMessages } from '@/i18n/worldMapMessages'
import type { MacroRegionFootprint, TravelEstimateResponse, WorldMapLocation } from '@/types/rpg'

const props = withDefaults(
  defineProps<{
    open: boolean
    locale: SupportedLocale
    locations: WorldMapLocation[]
    regions?: MacroRegionFootprint[]
    loading?: boolean
    currentLocationId?: string
    currentLocationName?: string
    currentX: number
    currentY: number
    currentZ: number
    estimateFn?: (loc: WorldMapLocation) => Promise<TravelEstimateResponse | null>
  }>(),
  {
    regions: () => [],
  },
)

const emit = defineEmits<{
  close: []
  confirmMove: [payload: { location: WorldMapLocation; sceneDescription?: string; estimate?: TravelEstimateResponse | null }]
  confirmCustomMove: [payload: { locationName: string; sceneDescription?: string }]
}>()

const msg = computed(() => getWorldMapMessages(props.locale))

const VIEW_W = 800
const VIEW_H = 480
const PAD = 38
const PLOT_W = VIEW_W - PAD * 2
const PLOT_H = VIEW_H - PAD * 2
const MIN_SPAN_X = 80

const selectedGroupKey = ref<string | null>(null)
const selectedLocationId = ref<string | null>(null)
const selectedRegionClusterKey = ref<string | null>(null)
const expandedClusterMemberKeys = ref<Set<string>>(new Set())
const inspectedCluster = ref<DisplayClusterNode | null>(null)
const reckoningCardRef = ref<HTMLElement | null>(null)
const estimating = ref(false)
const estimate = ref<TravelEstimateResponse | null>(null)
const sceneDescription = ref('')
const customDestination = ref('')

// Camera state in world meters
const camCenterX = ref(0)
const camCenterY = ref(0)
const camSpanX = ref(4500)
const cameraInitialized = ref(false)

// Drag pan state
const svgRef = ref<SVGSVGElement | null>(null)
const isPanning = ref(false)
let panStartClientX = 0
let panStartClientY = 0
let panStartCamX = 0
let panStartCamY = 0
let panDragged = false
let hasPointerCapture = false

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

const fullBounds = computed(() => {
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
  const rawSpanX = Math.max(600, maxX - minX)
  const rawSpanY = Math.max(450, maxY - minY)
  const padX = rawSpanX * 0.14
  const padY = rawSpanY * 0.14
  const bx0 = minX - padX
  const bx1 = maxX + padX
  const by0 = minY - padY
  const by1 = maxY + padY
  const aspectSpanX = Math.max(bx1 - bx0, (by1 - by0) * (PLOT_W / PLOT_H), 600)
  return {
    minX: bx0,
    maxX: bx1,
    minY: by0,
    maxY: by1,
    centerX: (bx0 + bx1) / 2,
    centerY: (by0 + by1) / 2,
    spanX: aspectSpanX,
  }
})

const maxSpanX = computed(() => Math.max(fullBounds.value.spanX * 1.18, 6000))
const camSpanY = computed(() => camSpanX.value * (PLOT_H / PLOT_W))

function resetToLocalZoom(): void {
  expandedClusterMemberKeys.value = new Set()
  const fullSpan = fullBounds.value.spanX
  if (fullSpan <= 5800) {
    // Small/compact world: fit nicely so all nearby landmarks are visible
    camCenterX.value = fullBounds.value.centerX
    camCenterY.value = fullBounds.value.centerY
    camSpanX.value = fullSpan
  } else {
    // Large world (e.g. 50km tower): default zoom larger around traveler's local region
    camCenterX.value = props.currentX
    camCenterY.value = props.currentY
    camSpanX.value = Math.min(Math.max(fullSpan * 0.14, 3400), 5400)
  }
  cameraInitialized.value = true
}

function fitWorldOverview(): void {
  expandedClusterMemberKeys.value = new Set()
  camCenterX.value = fullBounds.value.centerX
  camCenterY.value = fullBounds.value.centerY
  camSpanX.value = fullBounds.value.spanX
}

function zoomBy(factor: number, anchorWorldX?: number, anchorWorldY?: number): void {
  if (factor > 1) {
    expandedClusterMemberKeys.value = new Set()
  }
  const prevSpanX = camSpanX.value
  const prevSpanY = camSpanY.value
  const nextSpanX = Math.min(maxSpanX.value, Math.max(MIN_SPAN_X, prevSpanX * factor))
  if (nextSpanX === prevSpanX) return
  if (anchorWorldX !== undefined && anchorWorldY !== undefined) {
    const ratio = nextSpanX / prevSpanX
    const nextSpanY = nextSpanX * (PLOT_H / PLOT_W)
    camCenterX.value = anchorWorldX - (anchorWorldX - camCenterX.value) * ratio
    camCenterY.value = anchorWorldY - (anchorWorldY - camCenterY.value) * (nextSpanY / prevSpanY)
  }
  camSpanX.value = nextSpanX
}

function zoomIn(): void {
  zoomBy(0.68)
}

function zoomOut(): void {
  zoomBy(1.45)
}

function toSvgX(worldX: number): number {
  const minX = camCenterX.value - camSpanX.value / 2
  return PAD + ((worldX - minX) / Math.max(1, camSpanX.value)) * PLOT_W
}

function toSvgY(worldY: number): number {
  const minY = camCenterY.value - camSpanY.value / 2
  return PAD + (1 - (worldY - minY) / Math.max(1, camSpanY.value)) * PLOT_H
}

function macroTerrainPatternId(terrain: string): string {
  switch (terrain) {
    case 'forest':
      return 'url(#terrainForestPattern)'
    case 'mountain':
      return 'url(#terrainMountainPattern)'
    case 'sea':
      return 'url(#terrainSeaPattern)'
    case 'swamp':
      return 'url(#terrainSwampPattern)'
    case 'wasteland':
      return 'url(#terrainWastelandPattern)'
    default:
      return 'url(#terrainForestPattern)'
  }
}

function macroTerrainStroke(terrain: string): string {
  switch (terrain) {
    case 'mountain':
      return 'rgba(92, 82, 74, 0.35)'
    case 'sea':
      return 'rgba(54, 102, 134, 0.32)'
    case 'swamp':
      return 'rgba(72, 96, 68, 0.34)'
    case 'wasteland':
      return 'rgba(154, 112, 56, 0.35)'
    default:
      return 'rgba(58, 98, 52, 0.34)'
  }
}

function macroBox(reg: MacroRegionFootprint) {
  const x0 = toSvgX(reg.min_x)
  const x1 = toSvgX(reg.max_x)
  const y0 = toSvgY(reg.max_y)
  const y1 = toSvgY(reg.min_y)
  const x = Math.min(x0, x1)
  const y = Math.min(y0, y1)
  const width = Math.max(12, Math.abs(x1 - x0))
  const height = Math.max(12, Math.abs(y1 - y0))
  const label = (props.locale && reg.translations?.[props.locale]) || reg.name
  return { x, y, width, height, cx: x + width / 2, label }
}

function svgPointToWorld(clientX: number, clientY: number): { wx: number; wy: number } {
  const el = svgRef.value
  const rect = el?.getBoundingClientRect()
  const w = rect && rect.width > 0 ? rect.width : VIEW_W
  const h = rect && rect.height > 0 ? rect.height : VIEW_H
  const svgX = rect && rect.width > 0 ? ((clientX - rect.left) / w) * VIEW_W : VIEW_W / 2
  const svgY = rect && rect.height > 0 ? ((clientY - rect.top) / h) * VIEW_H : VIEW_H / 2
  const minX = camCenterX.value - camSpanX.value / 2
  const minY = camCenterY.value - camSpanY.value / 2
  const wx = minX + ((svgX - PAD) / PLOT_W) * camSpanX.value
  const wy = minY + (1 - (svgY - PAD) / PLOT_H) * camSpanY.value
  return { wx, wy }
}

function handleWheel(e: WheelEvent): void {
  const { wx, wy } = svgPointToWorld(e.clientX, e.clientY)
  zoomBy(e.deltaY > 0 ? 1.2 : 0.82, wx, wy)
}

function handlePointerDown(e: PointerEvent): void {
  if (e.button !== 0) return
  isPanning.value = true
  panDragged = false
  hasPointerCapture = false
  panStartClientX = e.clientX
  panStartClientY = e.clientY
  panStartCamX = camCenterX.value
  panStartCamY = camCenterY.value
}

function handlePointerMove(e: PointerEvent): void {
  if (!isPanning.value) return
  const dx = e.clientX - panStartClientX
  const dy = e.clientY - panStartClientY
  if (Math.hypot(dx, dy) > 5) {
    panDragged = true
    if (!hasPointerCapture) {
      try {
        svgRef.value?.setPointerCapture(e.pointerId)
        hasPointerCapture = true
      } catch {
        // ignore in JSDOM
      }
    }
  }
  if (!panDragged) return
  const rect = svgRef.value?.getBoundingClientRect()
  const w = rect && rect.width > 0 ? rect.width : VIEW_W
  const h = rect && rect.height > 0 ? rect.height : VIEW_H
  const svgDx = (dx / w) * VIEW_W
  const svgDy = (dy / h) * VIEW_H
  camCenterX.value = panStartCamX - (svgDx / PLOT_W) * camSpanX.value
  camCenterY.value = panStartCamY + (svgDy / PLOT_H) * camSpanY.value
}

function handlePointerUp(e: PointerEvent): void {
  if (!isPanning.value) return
  isPanning.value = false
  if (hasPointerCapture) {
    try {
      svgRef.value?.releasePointerCapture(e.pointerId)
    } catch {
      // ignore
    }
    hasPointerCapture = false
  }
  if (panDragged) {
    setTimeout(() => {
      panDragged = false
    }, 0)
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

function extractMacroPrefix(title: string): string {
  const dotIdx = title.indexOf('・')
  if (dotIdx > 0) return title.slice(0, dotIdx).trim()
  const midIdx = title.indexOf(' · ')
  if (midIdx > 0) return title.slice(0, midIdx).trim()
  return ''
}

interface DisplayClusterNode {
  key: string
  isRegionCluster: boolean
  members: LocationCluster[]
  primaryCluster: LocationCluster
  label: string
  subtitle: string
  icon: string
  centerX: number
  centerY: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  hasCurrent: boolean
}

const displayNodes = computed<DisplayClusterNode[]>(() => {
  const pxPerMeter = PLOT_W / Math.max(1, camSpanX.value)
  const items = clusters.value.map((c) => {
    const primary = primaryFloorForCluster(c)
    const title = effectiveTitle(primary)
    const macro = extractMacroPrefix(title)
    return {
      cluster: c,
      primary,
      title,
      macro,
      regionId: primary.region_id || '',
      kind: primary.location_kind || '',
    }
  })

  // Union-find style grouping based on zoom-dependent screen-space proximity & region identity
  const parent = items.map((_, i) => i)
  function find(i: number): number {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!
      i = parent[i]!
    }
    return i
  }
  function union(a: number, b: number): void {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[rb] = ra
  }

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]!
      const b = items[j]!
      if (expandedClusterMemberKeys.value.has(a.cluster.key) && expandedClusterMemberKeys.value.has(b.cluster.key)) {
        continue
      }
      const worldDist = Math.hypot(a.cluster.centerX - b.cluster.centerX, a.cluster.centerY - b.cluster.centerY)
      const screenDist = worldDist * pxPerMeter
      // Keep exact same-coordinate legacy entries (dist <= 12m, non-matching macro/region) separate
      if (worldDist <= 12 && !a.macro && !a.regionId) {
        continue
      }
      const sameMacro = Boolean(a.macro && b.macro && a.macro === b.macro)
      const sameRegion = Boolean(
        a.regionId &&
          b.regionId &&
          a.regionId === b.regionId &&
          a.kind !== 'road' &&
          b.kind !== 'road',
      )
      if (sameMacro && screenDist < 145) {
        union(i, j)
      } else if (sameRegion && !a.macro && !b.macro && screenDist < 115) {
        union(i, j)
      } else if (
        worldDist > 12 &&
        screenDist < 30 &&
        (!a.macro || !b.macro || a.macro === b.macro) &&
        (!a.regionId || !b.regionId || a.regionId === b.regionId)
      ) {
        union(i, j)
      }
    }
  }

  const grouped = new Map<number, typeof items>()
  for (let i = 0; i < items.length; i++) {
    const r = find(i)
    const arr = grouped.get(r) ?? []
    arr.push(items[i]!)
    grouped.set(r, arr)
  }

  const result: DisplayClusterNode[] = []
  for (const [, group] of grouped) {
    if (group.length === 1) {
      const item = group[0]!
      const c = item.cluster
      const hasCurrent = c.floors.some((f) => isCurrentLocation(f))
      result.push({
        key: c.key,
        isRegionCluster: false,
        members: [c],
        primaryCluster: c,
        label: item.title,
        subtitle: effectiveSubtitle(item.primary),
        icon: effectiveIcon(item.primary),
        centerX: c.centerX,
        centerY: c.centerY,
        minX: c.minX,
        maxX: c.maxX,
        minY: c.minY,
        maxY: c.maxY,
        hasCurrent,
      })
      continue
    }

    // Multi-location collapsed cluster
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    let sumX = 0
    let sumY = 0
    let hasCurrent = false
    for (const item of group) {
      const c = item.cluster
      minX = Math.min(minX, c.minX)
      maxX = Math.max(maxX, c.maxX)
      minY = Math.min(minY, c.minY)
      maxY = Math.max(maxY, c.maxY)
      sumX += c.centerX
      sumY += c.centerY
      if (c.floors.some((f) => isCurrentLocation(f))) {
        hasCurrent = true
      }
    }
    const cx = sumX / group.length
    const cy = sumY / group.length
    const macroCounts = new Map<string, number>()
    for (const it of group) {
      if (it.macro) macroCounts.set(it.macro, (macroCounts.get(it.macro) ?? 0) + 1)
    }
    let label = ''
    let bestMacroCount = 0
    for (const [mName, cnt] of macroCounts) {
      if (cnt > bestMacroCount) {
        bestMacroCount = cnt
        label = mName
      }
    }
    const allRegionIds = new Set(group.map((g) => g.regionId).filter(Boolean))
    if (!label && allRegionIds.size === 1 && allRegionIds.has('region-port')) {
      label = msg.value.harborRegionLabel
    }
    if (!label) {
      const anchor = group.find((g) => g.kind !== 'outskirts') ?? group[0]!
      label = `${anchor.title} ${msg.value.nearbyClusterSuffix}`
    }
    const primaryItem =
      group.find((g) => g.cluster.floors.some((f) => isCurrentLocation(f))) ??
      group.find((g) => g.macro === label) ??
      group[0]!
    const icon = allRegionIds.has('region-port') && !bestMacroCount ? '🏘️' : effectiveIcon(primaryItem.primary)
    result.push({
      key: `region-cluster:${group.map((g) => g.cluster.key).sort().join('|')}`,
      isRegionCluster: true,
      members: group.map((g) => g.cluster),
      primaryCluster: primaryItem.cluster,
      label,
      subtitle: '',
      icon,
      centerX: cx,
      centerY: cy,
      minX,
      maxX,
      minY,
      maxY,
      hasCurrent,
    })
  }
  return result
})

function nodeBox(node: DisplayClusterNode) {
  const rawLeft = toSvgX(node.minX)
  const rawRight = toSvgX(node.maxX)
  const rawTop = toSvgY(node.maxY)
  const rawBottom = toSvgY(node.minY)
  const cx = toSvgX(node.centerX)
  const cy = toSvgY(node.centerY)
  const minBox = node.isRegionCluster ? 42 : 28
  const width = Math.max(minBox, Math.abs(rawRight - rawLeft))
  const height = Math.max(node.isRegionCluster ? 42 : 26, Math.abs(rawBottom - rawTop))
  return {
    x: cx - width / 2,
    y: cy - height / 2,
    width,
    height,
    cx,
    cy,
  }
}

const scaleBarInfo = computed(() => {
  const metersFor100Px = (100 / PLOT_W) * camSpanX.value
  const niceSteps = [25, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000]
  const meters = niceSteps.find((s) => s >= metersFor100Px * 0.75) ?? 50000
  const barPx = Math.max(28, Math.min(130, (meters / Math.max(1, camSpanX.value)) * PLOT_W))
  const isZh = props.locale.startsWith('zh')
  const label =
    meters >= 1000
      ? isZh
        ? `${meters / 1000} 公里`
        : `${meters / 1000} km`
      : isZh
        ? `${meters} 公尺`
        : `${meters} m`
  return { barPx, label }
})

const activeCluster = computed(() => clusters.value.find((c) => c.key === selectedGroupKey.value) ?? null)

const activeRegionCluster = computed(
  () =>
    displayNodes.value.find((n) => n.isRegionCluster && n.key === selectedRegionClusterKey.value) ??
    inspectedCluster.value,
)

const selectedLocation = computed(
  () => visibleLocations.value.find((l) => l.id === selectedLocationId.value) ?? null,
)

function isCurrentLocation(loc: WorldMapLocation): boolean {
  if (props.currentLocationId && loc.id === props.currentLocationId) return true
  if (props.currentLocationName && loc.name === props.currentLocationName) return true
  return false
}

async function selectLocation(loc: WorldMapLocation, clusterKey: string): Promise<void> {
  selectedRegionClusterKey.value = null
  inspectedCluster.value = null
  selectedGroupKey.value = clusterKey
  selectedLocationId.value = loc.id
  estimate.value = null
  if (isCurrentLocation(loc)) {
    return
  }
  void nextTick(() => {
    if (typeof reckoningCardRef.value?.scrollIntoView === 'function') {
      reckoningCardRef.value.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  })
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

function zoomIntoRegionCluster(node: {
  centerX: number
  centerY: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  members: LocationCluster[]
}): void {
  const nextExpanded = new Set(expandedClusterMemberKeys.value)
  for (const m of node.members) {
    nextExpanded.add(m.key)
  }
  expandedClusterMemberKeys.value = nextExpanded

  let minMemberDist = Infinity
  for (let i = 0; i < node.members.length; i++) {
    for (let j = i + 1; j < node.members.length; j++) {
      const a = node.members[i]!
      const b = node.members[j]!
      const d = Math.hypot(a.centerX - b.centerX, a.centerY - b.centerY)
      if (d > 12 && d < minMemberDist) {
        minMemberDist = d
      }
    }
  }

  const spanX = Math.max(node.maxX - node.minX, 180)
  const spanY = Math.max(node.maxY - node.minY, 120)
  const fitSpan = Math.max(spanX * 1.55, spanY * (PLOT_W / PLOT_H) * 1.55)
  const separateSpan = Number.isFinite(minMemberDist) ? (minMemberDist * PLOT_W) / 165 : fitSpan
  const desiredSpan = Math.min(fitSpan, Math.max(MIN_SPAN_X, separateSpan))
  camCenterX.value = node.centerX
  camCenterY.value = node.centerY
  camSpanX.value = Math.min(
    maxSpanX.value,
    Math.max(MIN_SPAN_X, Math.min(desiredSpan, Math.max(MIN_SPAN_X, camSpanX.value * 0.45))),
  )
}

function selectDisplayNode(node: DisplayClusterNode): void {
  if (panDragged) {
    panDragged = false
    return
  }
  if (node.isRegionCluster) {
    selectedGroupKey.value = null
    selectedLocationId.value = null
    estimate.value = null
    selectedRegionClusterKey.value = node.key
    inspectedCluster.value = node
    zoomIntoRegionCluster(node)
    return
  }
  const target = primaryFloorForCluster(node.primaryCluster)
  void selectLocation(target, node.primaryCluster.key)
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
    estimate: estimate.value,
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
      selectedRegionClusterKey.value = null
      inspectedCluster.value = null
      expandedClusterMemberKeys.value = new Set()
      estimate.value = null
      sceneDescription.value = ''
      customDestination.value = ''
      cameraInitialized.value = false
      resetToLocalZoom()
    }
  },
)

watch(
  () => visibleLocations.value.length,
  (len, prev) => {
    if (props.open && len > 0 && (!cameraInitialized.value || prev === 0)) {
      resetToLocalZoom()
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
            <template v-else>
              <!-- Floating Parchment Zoom & Navigation Toolbar -->
              <div class="parchment-zoom-toolbar">
                <button
                  type="button"
                  class="parchment-zoom-btn"
                  data-zoom-action="in"
                  :aria-label="msg.zoomInAria"
                  :title="msg.zoomInAria"
                  @click="zoomIn"
                >
                  ＋
                </button>
                <button
                  type="button"
                  class="parchment-zoom-btn"
                  data-zoom-action="out"
                  :aria-label="msg.zoomOutAria"
                  :title="msg.zoomOutAria"
                  @click="zoomOut"
                >
                  －
                </button>
                <button
                  type="button"
                  class="parchment-zoom-btn"
                  data-zoom-action="center"
                  :aria-label="msg.centerOnYouAria"
                  :title="msg.centerOnYouAria"
                  @click="resetToLocalZoom"
                >
                  ⌖
                </button>
                <button
                  type="button"
                  class="parchment-zoom-btn"
                  data-zoom-action="fit"
                  :aria-label="msg.fitWorldAria"
                  :title="msg.fitWorldAria"
                  @click="fitWorldOverview"
                >
                  ⛶
                </button>
              </div>

              <svg
                ref="svgRef"
                class="parchment-svg"
                :class="{ 'is-panning': isPanning }"
                :viewBox="`0 0 ${VIEW_W} ${VIEW_H}`"
                role="img"
                :aria-label="msg.atlasTitle"
                @wheel.prevent="handleWheel"
                @pointerdown="handlePointerDown"
                @pointermove="handlePointerMove"
                @pointerup="handlePointerUp"
                @pointercancel="handlePointerUp"
              >
                <defs>
                  <radialGradient id="parchmentGlow" cx="50%" cy="48%" r="68%">
                    <stop offset="0%" stop-color="#f7ebd2" />
                    <stop offset="68%" stop-color="#ead4ab" />
                    <stop offset="100%" stop-color="#d5b683" />
                  </radialGradient>

                  <!-- Subtle Aged Parchment Paper Fiber & Stipple Watermark -->
                  <pattern id="parchmentPaperGrain" width="120" height="120" patternUnits="userSpaceOnUse">
                    <circle cx="14" cy="22" r="0.8" fill="#7d582b" fill-opacity="0.11" />
                    <circle cx="68" cy="15" r="0.6" fill="#7d582b" fill-opacity="0.09" />
                    <circle cx="104" cy="48" r="0.9" fill="#6b4821" fill-opacity="0.09" />
                    <circle cx="42" cy="78" r="0.7" fill="#7d582b" fill-opacity="0.10" />
                    <circle cx="92" cy="102" r="0.8" fill="#6b4821" fill-opacity="0.08" />
                    <path d="M 8 44 Q 26 39 44 45" fill="none" stroke="#8b6535" stroke-opacity="0.06" stroke-width="0.7" />
                    <path d="M 62 88 Q 86 94 112 86" fill="none" stroke="#8b6535" stroke-opacity="0.05" stroke-width="0.7" />
                  </pattern>

                  <!-- Cartographic Latitude / Longitude Hairline Grid -->
                  <pattern id="cartographicGrid" width="80" height="80" patternUnits="userSpaceOnUse">
                    <path d="M 80 0 L 0 0 0 80" fill="none" stroke="#835d32" stroke-opacity="0.08" stroke-width="0.7" />
                  </pattern>

                  <!-- Macro Region Translucent Terrain Watermark Patterns -->
                  <pattern id="terrainForestPattern" width="32" height="32" patternUnits="userSpaceOnUse">
                    <rect width="32" height="32" fill="#3a6b35" fill-opacity="0.09" />
                    <path d="M 8 24 L 14 10 L 20 24 M 22 26 L 26 16 L 30 26" fill="none" stroke="#3a6b35" stroke-opacity="0.22" stroke-width="1" />
                  </pattern>
                  <pattern id="terrainMountainPattern" width="36" height="32" patternUnits="userSpaceOnUse">
                    <rect width="36" height="32" fill="#6d645b" fill-opacity="0.1" />
                    <path d="M 4 26 L 14 9 L 22 26 M 18 26 L 26 12 L 34 26" fill="none" stroke="#5e544b" stroke-opacity="0.24" stroke-width="1" />
                  </pattern>
                  <pattern id="terrainSeaPattern" width="36" height="24" patternUnits="userSpaceOnUse">
                    <rect width="36" height="24" fill="#366686" fill-opacity="0.09" />
                    <path d="M 2 10 Q 9 6 18 10 T 34 10 M 4 19 Q 12 15 20 19 T 34 19" fill="none" stroke="#366686" stroke-opacity="0.22" stroke-width="1" />
                  </pattern>
                  <pattern id="terrainSwampPattern" width="34" height="28" patternUnits="userSpaceOnUse">
                    <rect width="34" height="28" fill="#4f6b47" fill-opacity="0.1" />
                    <path d="M 4 18 H 18 M 14 10 H 28 M 9 24 H 24" fill="none" stroke="#4f6b47" stroke-opacity="0.22" stroke-width="1" stroke-dasharray="3 3" />
                  </pattern>
                  <pattern id="terrainWastelandPattern" width="32" height="32" patternUnits="userSpaceOnUse">
                    <rect width="32" height="32" fill="#a87735" fill-opacity="0.09" />
                    <circle cx="9" cy="10" r="0.9" fill="#8b5e22" fill-opacity="0.24" />
                    <circle cx="24" cy="22" r="0.9" fill="#8b5e22" fill-opacity="0.22" />
                    <path d="M 4 25 Q 16 20 28 25" fill="none" stroke="#8b5e22" stroke-opacity="0.18" stroke-width="0.9" />
                  </pattern>

                  <clipPath id="parchmentViewportClip">
                    <rect x="12" y="12" :width="VIEW_W - 24" :height="VIEW_H - 24" rx="10" />
                  </clipPath>
                </defs>

                <!-- Parchment Base + Patterns -->
                <rect x="0" y="0" :width="VIEW_W" :height="VIEW_H" rx="14" fill="url(#parchmentGlow)" stroke="#9b7748" stroke-width="2" />
                <rect x="0" y="0" :width="VIEW_W" :height="VIEW_H" rx="14" fill="url(#parchmentPaperGrain)" pointer-events="none" />
                <rect x="12" y="12" :width="VIEW_W - 24" :height="VIEW_H - 24" rx="10" fill="url(#cartographicGrid)" pointer-events="none" />

                <!-- Faint Antique Cartography Watermarks (Rhumb Lines, Central Astrolabe, Terrain Motifs) -->
                <g class="parchment-watermarks" pointer-events="none" clip-path="url(#parchmentViewportClip)">
                  <!-- Rhumb navigation rays -->
                  <g stroke="#7a5429" stroke-opacity="0.075" stroke-width="0.8" stroke-dasharray="5 6">
                    <line x1="400" y1="240" x2="0" y2="40" />
                    <line x1="400" y1="240" x2="800" y2="40" />
                    <line x1="400" y1="240" x2="0" y2="440" />
                    <line x1="400" y1="240" x2="800" y2="440" />
                    <line x1="400" y1="240" x2="400" y2="0" />
                    <line x1="400" y1="240" x2="400" y2="480" />
                    <line x1="400" y1="240" x2="0" y2="240" />
                    <line x1="400" y1="240" x2="800" y2="240" />
                  </g>

                  <!-- Central Astrolabe / Wind-Rose Watermark -->
                  <g transform="translate(400, 240)" opacity="0.075" fill="none" stroke="#68431b">
                    <circle cx="0" cy="0" r="145" stroke-width="1.4" />
                    <circle cx="0" cy="0" r="136" stroke-width="0.8" stroke-dasharray="3 5" />
                    <circle cx="0" cy="0" r="88" stroke-width="1" />
                    <path d="M 0 -132 L 13 -13 L 132 0 L 13 13 L 0 132 L -13 13 L -132 0 L -13 -13 Z" stroke-width="1.1" fill="#7c5429" fill-opacity="0.18" />
                    <path d="M -78 -78 L -8 -12 L 0 0 L -12 -8 Z M 78 -78 L 12 -8 L 0 0 L 8 -12 Z M 78 78 L 8 12 L 0 0 L 12 8 Z M -78 78 L -12 8 L 0 0 L -8 12 Z" fill="#68431b" fill-opacity="0.35" />
                  </g>

                  <!-- Subtle Corner Mountain & Sea-Wave Illustrations -->
                  <g opacity="0.095" fill="none" stroke="#6a461e" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">
                    <!-- North-west distant mountain sketch -->
                    <path d="M 48 118 L 72 86 L 90 104 L 108 78 L 136 118" />
                    <path d="M 108 78 L 104 96 M 72 86 L 69 101" />
                    <!-- South-east harbor sea ripples -->
                    <path d="M 624 416 Q 642 408 660 416 T 696 416 T 732 416" />
                    <path d="M 642 428 Q 660 420 678 428 T 714 428 T 750 428" />
                  </g>
                </g>

                <!-- Double-ruled Antique Atlas Frame -->
                <rect x="10" y="10" :width="VIEW_W - 20" :height="VIEW_H - 20" rx="10" fill="none" stroke="#8a6539" stroke-opacity="0.4" stroke-dasharray="6 4" pointer-events="none" />
                <rect x="15" y="15" :width="VIEW_W - 30" :height="VIEW_H - 30" rx="8" fill="none" stroke="#8a6539" stroke-opacity="0.18" pointer-events="none" />

                <!-- Clipped World Map Entities -->
                <g clip-path="url(#parchmentViewportClip)">
                  <!-- Macro Region Terrain Footprints (below nodes & pins) -->
                  <g class="macro-region-watermarks" pointer-events="none">
                    <g
                      v-for="reg in regions"
                      :key="reg.id"
                      class="macro-region-footprint"
                      :data-macro-terrain="reg.macro_terrain"
                    >
                      <rect
                        :x="macroBox(reg).x"
                        :y="macroBox(reg).y"
                        :width="macroBox(reg).width"
                        :height="macroBox(reg).height"
                        rx="12"
                        :fill="macroTerrainPatternId(reg.macro_terrain)"
                        :stroke="macroTerrainStroke(reg.macro_terrain)"
                        stroke-width="1.2"
                        stroke-dasharray="6 4"
                      />
                      <text
                        v-if="macroBox(reg).width >= 44"
                        :x="macroBox(reg).cx"
                        :y="macroBox(reg).y + 15"
                        text-anchor="middle"
                        fill="#4e3b25"
                        fill-opacity="0.55"
                        font-size="11"
                        font-style="italic"
                      >
                        {{ macroBox(reg).label }}
                      </text>
                    </g>
                  </g>

                  <g
                    v-for="node in displayNodes"
                    :key="node.key"
                    class="parchment-node-group"
                    :data-cluster-key="node.isRegionCluster ? undefined : node.primaryCluster.key"
                    :data-region-cluster-key="node.isRegionCluster ? node.key : undefined"
                    style="cursor: pointer"
                    @click="selectDisplayNode(node)"
                  >
                    <!-- Region Cluster Aura -->
                    <template v-if="node.isRegionCluster">
                      <title>{{ node.label }} ({{ node.members.length }})</title>
                      <circle
                        :cx="nodeBox(node).cx"
                        :cy="nodeBox(node).cy"
                        r="26"
                        :fill="selectedRegionClusterKey === node.key ? 'rgba(139, 77, 36, 0.25)' : 'rgba(122, 85, 42, 0.16)'"
                        :stroke="node.hasCurrent ? '#7f2414' : '#7b552a'"
                        :stroke-width="node.hasCurrent ? 2.2 : 1.5"
                        stroke-dasharray="4 3"
                      />
                      <text
                        :x="nodeBox(node).cx"
                        :y="nodeBox(node).cy + 6"
                        text-anchor="middle"
                        font-size="19"
                      >
                        {{ node.icon }}
                      </text>
                      <!-- Wax Count Badge -->
                      <circle
                        :cx="nodeBox(node).cx + 18"
                        :cy="nodeBox(node).cy - 18"
                        r="10"
                        fill="#7f2414"
                        stroke="#fdf5e4"
                        stroke-width="1.5"
                      />
                      <text
                        :x="nodeBox(node).cx + 18"
                        :y="nodeBox(node).cy - 14.5"
                        text-anchor="middle"
                        font-size="10.5"
                        font-weight="700"
                        fill="#fdf5e4"
                      >
                        {{ node.members.length }}
                      </text>
                      <text
                        :x="nodeBox(node).cx"
                        :y="nodeBox(node).cy + 40"
                        text-anchor="middle"
                        font-size="12"
                        font-weight="700"
                        fill="#3b2511"
                      >
                        {{ node.label }}
                      </text>
                    </template>

                    <!-- Individual Landmark / Building Node -->
                    <template v-else>
                      <rect
                        :x="nodeBox(node).x"
                        :y="nodeBox(node).y"
                        :width="nodeBox(node).width"
                        :height="nodeBox(node).height"
                        rx="6"
                        :fill="selectedGroupKey === node.primaryCluster.key ? 'rgba(139, 77, 36, 0.24)' : 'rgba(122, 85, 42, 0.11)'"
                        :stroke="
                          node.hasCurrent
                            ? '#7f2414'
                            : selectedGroupKey === node.primaryCluster.key
                              ? '#5c3614'
                              : '#8b683b'
                        "
                        :stroke-width="selectedGroupKey === node.primaryCluster.key || node.hasCurrent ? 2.2 : 1.1"
                        :stroke-dasharray="isLocationUnderConstruction(primaryFloorForCluster(node.primaryCluster)) ? '4 3' : undefined"
                      />
                      <text
                        :x="nodeBox(node).cx"
                        :y="nodeBox(node).cy + 5"
                        text-anchor="middle"
                        font-size="18"
                      >
                        {{ node.icon }}
                      </text>
                      <text
                        :x="nodeBox(node).cx"
                        :y="nodeBox(node).y + nodeBox(node).height + 14"
                        text-anchor="middle"
                        font-size="11.5"
                        font-weight="600"
                        fill="#3b2511"
                      >
                        {{ node.label }}
                      </text>
                      <text
                        v-if="node.subtitle && camSpanX <= 6500"
                        :x="nodeBox(node).cx"
                        :y="nodeBox(node).y + nodeBox(node).height + 26"
                        text-anchor="middle"
                        font-size="9.5"
                        fill="#6d4c2a"
                      >
                        {{ node.subtitle }}
                      </text>
                    </template>
                  </g>

                  <!-- Current Traveler Marker -->
                  <g :transform="`translate(${toSvgX(currentX)}, ${toSvgY(currentY)})`" pointer-events="none">
                    <circle cx="0" cy="0" r="11" fill="#9c2c18" fill-opacity="0.2" />
                    <circle cx="0" cy="0" r="6.5" fill="#9c2c18" stroke="#fdf5e4" stroke-width="2" />
                  </g>
                </g>

                <!-- Fixed Pinned Compass Rose -->
                <g transform="translate(744, 52)" opacity="0.88" pointer-events="none">
                  <circle cx="0" cy="0" r="22" fill="#f3e2be" stroke="#6f4e2a" stroke-width="1.2" />
                  <path d="M 0 -17 L 5 0 L 0 -5 L -5 0 Z" fill="#7c2f1d" />
                  <path d="M 0 17 L 4 0 L 0 4 L -4 0 Z" fill="#6f4e2a" />
                  <text x="0" y="-25" text-anchor="middle" font-size="11" font-weight="700" fill="#4b3218">{{ msg.bearingNorth }}</text>
                  <text x="0" y="34" text-anchor="middle" font-size="10" fill="#6b4b29">{{ msg.bearingSouth }}</text>
                  <text x="-29" y="4" text-anchor="middle" font-size="10" fill="#6b4b29">{{ msg.bearingWest }}</text>
                  <text x="29" y="4" text-anchor="middle" font-size="10" fill="#6b4b29">{{ msg.bearingEast }}</text>
                </g>

                <!-- Ground Scale Legend -->
                <g transform="translate(26, 448)" pointer-events="none">
                  <rect x="-4" y="-14" :width="scaleBarInfo.barPx + 14" height="22" rx="4" fill="#f5e6c5" fill-opacity="0.72" />
                  <path :d="`M 0 0 L 0 4 L ${scaleBarInfo.barPx} 4 L ${scaleBarInfo.barPx} 0`" fill="none" stroke="#5c3d1e" stroke-width="1.4" />
                  <text :x="scaleBarInfo.barPx / 2" y="-3" text-anchor="middle" font-size="9.5" font-weight="600" fill="#4e3318">
                    {{ scaleBarInfo.label }}
                  </text>
                </g>
              </svg>
            </template>
          </div>

          <aside class="parchment-detail-pane">
            <!-- Region Cluster Inspector Card -->
            <div
              v-if="activeRegionCluster"
              class="parchment-reckoning-card"
            >
              <div class="parchment-dest-header">
                <span class="parchment-dest-icon">{{ activeRegionCluster.icon }}</span>
                <div>
                  <h3 class="parchment-dest-name">{{ activeRegionCluster.label }}</h3>
                  <p class="parchment-dest-sub">{{ msg.clusterContainsHeading }} ({{ activeRegionCluster.members.length }})</p>
                </div>
              </div>
              <p class="parchment-cluster-hint">{{ msg.clusterZoomHint }}</p>
              <ul class="parchment-cluster-list">
                <li v-for="member in activeRegionCluster.members" :key="member.key">
                  <button
                    type="button"
                    class="parchment-cluster-item-btn"
                    @click="selectLocation(primaryFloorForCluster(member), member.key)"
                  >
                    <span>{{ effectiveIcon(primaryFloorForCluster(member)) }}</span>
                    <span class="parchment-cluster-item-title">
                      {{ effectiveTitle(primaryFloorForCluster(member)) }}
                      <small v-if="effectiveSubtitle(primaryFloorForCluster(member))">
                        · {{ effectiveSubtitle(primaryFloorForCluster(member)) }}
                      </small>
                    </span>
                  </button>
                </li>
              </ul>
              <button
                type="button"
                class="parchment-btn-confirm"
                style="margin-top: 0.6rem; width: 100%"
                @click="zoomIntoRegionCluster(activeRegionCluster)"
              >
                {{ msg.clusterZoomInBtn }}
              </button>
            </div>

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

            <div
              v-if="selectedLocation"
              ref="reckoningCardRef"
              class="parchment-reckoning-card"
              :class="{ 'is-confirm-dialog': !isCurrentLocation(selectedLocation) }"
              :role="!isCurrentLocation(selectedLocation) ? 'dialog' : undefined"
              :aria-label="!isCurrentLocation(selectedLocation) ? msg.travelEstimateHeading : undefined"
            >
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

            <p v-else-if="!activeRegionCluster" class="parchment-select-hint">{{ msg.selectDestinationHint }}</p>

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
  position: relative;
  min-height: 360px;
}
.parchment-zoom-toolbar {
  position: absolute;
  top: 18px;
  left: 18px;
  z-index: 3;
  display: flex;
  gap: 0.28rem;
  padding: 0.25rem;
  border-radius: 9px;
  background: rgba(247, 235, 210, 0.88);
  border: 1px solid rgba(124, 86, 42, 0.45);
  box-shadow: 0 3px 10px rgba(58, 36, 16, 0.16);
}
.parchment-zoom-btn {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid rgba(139, 104, 59, 0.45);
  border-radius: 6px;
  background: rgba(255, 249, 236, 0.9);
  color: #472d14;
  font-size: 0.9rem;
  font-weight: 700;
  cursor: pointer;
}
.parchment-zoom-btn:hover {
  background: #ead1a2;
}
.parchment-svg {
  width: 100%;
  height: auto;
  display: block;
  border-radius: 12px;
  touch-action: none;
  cursor: grab;
  user-select: none;
}
.parchment-svg.is-panning {
  cursor: grabbing;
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
.parchment-cluster-hint {
  margin: 0.45rem 0 0.5rem;
  font-size: 0.78rem;
  color: #6a4927;
}
.parchment-cluster-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  max-height: 210px;
  overflow-y: auto;
}
.parchment-cluster-item-btn {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  text-align: left;
  padding: 0.4rem 0.55rem;
  border-radius: 8px;
  border: 1px solid rgba(139, 104, 59, 0.38);
  background: rgba(253, 248, 236, 0.85);
  color: #3a2410;
  font-size: 0.84rem;
  cursor: pointer;
}
.parchment-cluster-item-btn:hover {
  background: #edd7ae;
}
.parchment-cluster-item-title small {
  color: #6d4c2a;
  font-size: 0.76rem;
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
.parchment-reckoning-card.is-confirm-dialog {
  border: 1.5px solid #8a5020;
  box-shadow: 0 4px 14px rgba(96, 52, 16, 0.14);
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
