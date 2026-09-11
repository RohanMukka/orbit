/**
 * Chapter pinning and hand-off.
 *
 * Each chapter is a section taller than the viewport wrapped around a sticky
 * stage exactly one viewport high. While that stage is pinned the copy sits
 * dead centre of the frame and stays there; the section's surplus height is
 * how long it holds there.
 *
 * Before this the copy simply scrolled past, and a chapter was declared active
 * by rounding scroll progress to the nearest fifth — which is only true at one
 * scroll position per chapter. At both ends of every chapter's window the
 * headline sat 200-300px above the top of the frame or the same distance below
 * the bottom of it, at full opacity, and chapter 05 owned the last 30% of the
 * page by which point its copy had left the screen entirely. That is the blank
 * black screen just before the outro.
 *
 * Everything downstream — which chapter is current, how far the camera has
 * travelled between shots, how solid the copy is — is now derived from where
 * the stages actually are, measured. The old formula asserted a page of
 * one-viewport sections in a comment in the camera rig, and nothing kept that
 * assertion and the stylesheet in step.
 */

/**
 * How far a stage may scroll out of its pin before its copy is gone, as a
 * fraction of the viewport.
 */
const FADE = 0.36

/**
 * How much of that travel the copy gives back. At 0 it would sit still and
 * simply dissolve, which is dead; at 1 it rides the page and the headline is
 * clipped by the top of the frame while still a fifth visible — the exact
 * fault this file exists to fix, reintroduced at the edges. Holding back most
 * of it leaves a sixth of the fade as real movement and keeps every legible
 * frame inside the viewport.
 */
const GIVE = 0.84

const stages: (HTMLElement | null)[] = []
/** scrollY range over which each stage is stuck to the top of the viewport. */
let pins: { start: number; end: number }[] = []
const shown: number[] = []
const active: boolean[] = []

/** Stable per-index ref callbacks, so a re-render does not force a re-measure. */
const setters: ((el: HTMLElement | null) => void)[] = []
export function stageRef(i: number) {
  return (setters[i] ??= (el) => {
    stages[i] = el
    pins = []
  })
}

export function remeasure(): boolean {
  const y = window.scrollY
  const next: { start: number; end: number }[] = []
  for (const stage of stages) {
    const section = stage?.parentElement
    if (!stage || !section) return false
    const start = section.getBoundingClientRect().top + y
    const end = start + section.offsetHeight - stage.offsetHeight
    next.push({ start, end: Math.max(start, end) })
  }
  if (!next.length) return false
  pins = next
  return true
}

export interface ChapterScroll {
  /** Nearest chapter, for anything that switches rather than blends. */
  index: number
  /** Position along the chapter list: whole while pinned, fractional between. */
  float: number
}

/**
 * Fade every chapter by how far its stage has scrolled out of its pin, and
 * report where the page sits along the chapter list. Called once a frame from
 * the scroll driver — it writes to the DOM but never reads back from it, so it
 * costs no layout.
 */
export function updateChapters(scrollY: number, vh: number): ChapterScroll | null {
  if (!pins.length && !remeasure()) return null
  const last = pins.length - 1
  const fade = Math.max(1, vh * FADE)

  let float = last
  for (let i = 0; i <= last; i++) {
    if (scrollY > pins[i].end) continue
    if (i === 0) {
      float = 0
    } else {
      const from = pins[i - 1].end
      const t = (scrollY - from) / Math.max(1, pins[i].start - from)
      float = i - 1 + Math.min(1, Math.max(0, t))
    }
    break
  }

  for (let i = 0; i <= last; i++) {
    const stage = stages[i]
    if (!stage) continue
    const pin = pins[i]
    const above = scrollY > pin.end
    const out = Math.min(
      fade,
      above ? scrollY - pin.end : Math.max(0, pin.start - scrollY)
    )
    const t = out / fade
    // Squared, so the copy is faint well before it has travelled far enough
    // to reach the edge of the frame.
    const o = (1 - t) * (1 - t)
    if (shown[i] === undefined || Math.abs(o - shown[i]) > 0.002) {
      shown[i] = o
      stage.style.setProperty('--o', o.toFixed(3))
      // Give the copy back most of the travel, so it drifts rather than rides.
      stage.style.setProperty('--shift', `${(above ? out : -out) * GIVE}px`)
      stage.style.visibility = o < 0.004 ? 'hidden' : ''
    }
    // Drives the per-word reveal, which should run as the copy arrives rather
    // than when it becomes the nearest chapter — by then it is already read.
    const on = o > 0.02
    if (active[i] !== on) {
      active[i] = on
      stage.parentElement?.classList.toggle('is-active', on)
    }
  }

  return { index: Math.round(float), float }
}
