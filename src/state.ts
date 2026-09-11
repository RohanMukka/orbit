import { useSyncExternalStore } from 'react'

export interface Paint {
  id: string
  name: string
  code: string
  color: string
  flake: string
  finish: 'gloss' | 'satin' | 'chrome'
}

export const PAINTS: Paint[] = [
  { id: 'ember', name: 'Ember Flare', code: 'OR-01', color: '#ff4d1c', flake: '#ffb37a', finish: 'gloss' },
  { id: 'void', name: 'Void Black', code: 'OR-02', color: '#0b0b0d', flake: '#4a4d57', finish: 'gloss' },
  { id: 'glacier', name: 'Glacier Satin', code: 'OR-03', color: '#c9d3da', flake: '#ffffff', finish: 'satin' },
  { id: 'cobalt', name: 'Deep Cobalt', code: 'OR-04', color: '#17307a', flake: '#6f92ff', finish: 'gloss' },
  { id: 'moss', name: 'Verdant', code: 'OR-05', color: '#1d3b2a', flake: '#7ad6a0', finish: 'satin' },
  { id: 'liquid', name: 'Liquid Metal', code: 'OR-06', color: '#8f949c', flake: '#ffffff', finish: 'chrome' },
  { id: 'cyber', name: 'Cyber Neon', code: 'OR-07', color: '#00ffcc', flake: '#ff00ff', finish: 'chrome' },
]

export interface Rim {
  id: string
  name: string
  color: string
  metal: number
  rough: number
  emissive?: string
  emissiveIntensity?: number
}

export const RIMS: Rim[] = [
  { id: 'graphite', name: 'Graphite', color: '#70747c', metal: 1, rough: 0.17 },
  { id: 'polished', name: 'Polished', color: '#e0e5eb', metal: 1, rough: 0.05 },
  { id: 'bronze', name: 'Bronze', color: '#8a5a24', metal: 1, rough: 0.28 },
  { id: 'neon', name: 'Tron Neon', color: '#000000', metal: 0.1, rough: 0.5, emissive: '#00ffff', emissiveIntensity: 4.0 },
]

/**
 * Design mode. The visitor drags the actual silhouette curves and the body is
 * re-lofted underneath them — the one thing on this site that a downloaded
 * model could not do, and the reason the premise is worth claiming.
 *
 * Handles are indices into the key arrays in body.ts, and each is clamped to a
 * range where every reachable car still looks deliberate. Free-form dragging
 * would let a visitor break the hero object in about ten seconds.
 */
export interface Shape {
  roof: number[]
  width: number[]
}
export const ROOF_HANDLES = [2, 5, 7, 9]
export const WIDTH_HANDLES = [3, 5, 8]
export const ROOF_RANGE = 0.11
export const WIDTH_RANGE = 0.1
export const FLAT_SHAPE: Shape = { roof: [0, 0, 0, 0], width: [0, 0, 0] }

export type ViewMode = 'render' | 'clay' | 'wire'

export const VIEWS: { id: ViewMode; name: string }[] = [
  { id: 'render', name: 'Render' },
  { id: 'clay', name: 'Clay' },
  { id: 'wire', name: 'Blueprint' },
]

export interface Store {
  view: ViewMode
  paint: Paint
  rim: Rim
  night: boolean
  spin: boolean
  chapter: number
  /**
   * Position along the chapter list as a float: a whole number while a chapter
   * is pinned, sliding to the next across the gap between them. The camera cuts
   * its shots against this rather than against raw scroll progress, so the shot
   * holds for exactly as long as the copy does.
   */
  chapterFloat: number
  progress: number
  scrollVelocity: number
  loaded: boolean
  entered: boolean
  shape: Shape
  dragging: boolean
  exploded: boolean
  launching: boolean
  photoMode: boolean
  rain: boolean
  glitch: boolean
  flash: boolean
}

const urlView = new URLSearchParams(location.search).get('view') as ViewMode | null
/** ?view=clay pins the surface mode so the chapter script can't override it. */
export const viewLocked = !!urlView && VIEWS.some((v) => v.id === urlView)

let state: Store = {
  view: urlView && VIEWS.some((v) => v.id === urlView) ? urlView : 'render',
  paint: PAINTS[0],
  rim: RIMS[0],
  night: false,
  spin: true,
  chapter: 0,
  chapterFloat: 0,
  progress: 0,
  scrollVelocity: 0,
  loaded: false,
  entered: false,
  shape: FLAT_SHAPE,
  dragging: false,
  exploded: false,
  launching: false,
  photoMode: false,
  rain: false,
  glitch: false,
  flash: false,
}

const listeners = new Set<() => void>()

export function set(patch: Partial<Store>) {
  let changed = false
  for (const k of Object.keys(patch) as (keyof Store)[]) {
    if (state[k] !== patch[k]) changed = true
  }
  if (!changed) return
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const getSnapshot = () => state

export function useStore<T>(selector: (s: Store) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(getSnapshot()),
    () => selector(getSnapshot())
  )
}

/** Read outside React (render loop) without triggering re-renders. */
export const peek = () => state
