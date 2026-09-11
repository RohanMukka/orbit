import { Suspense, useEffect } from 'react'
import { Canvas } from '@react-three/fiber'
import { Preload, useProgress } from '@react-three/drei'
import * as THREE from 'three'
import { Car } from './car/Car'
import { Studio } from './scene/Studio'
import { ScannerLight } from './scene/ScannerLight'
import { Rig, SHOTS } from './scene/Rig'
import { Effects } from './scene/Effects'
import { Hyperspace } from './scene/Hyperspace'
import { Exhaust } from './scene/Exhaust'
import { WeldingSparks } from './scene/WeldingSparks'
import { CyberRain } from './scene/Weather'
import { CyberDust } from './scene/Dust'
import { TireSmoke } from './scene/TireSmoke'
import { FloorDust } from './scene/FloorDust'
import { Overlay } from './ui/Overlay'
import { updateChapters, remeasure } from './ui/pin'
import { set, peek, viewLocked, useStore } from './state'
import * as audio from './audio'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

function LoadFlag() {
  const { progress } = useProgress()
  useEffect(() => {
    if (progress >= 100) set({ loaded: true })
  }, [progress])
  // The body is built synchronously, so flag ready on first commit too.
  useEffect(() => {
    const t = setTimeout(() => set({ loaded: true }), 2400)
    return () => clearTimeout(t)
  }, [])
  return null
}

function useScrollDriver() {
  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    })

    /**
     * Lenis reports velocity as a raw per-frame delta, and it is spiky: a
     * wheel notch produces a spike of 50+ that collapses a frame or two later.
     * Fifteen different effects read scrollVelocity — camera fov and bank,
     * chromatic aberration, grain, bloom, fog, the HUD, the overlay tilt,
     * steering — so feeding them the raw value made every one of them chatter
     * in sync, which is the shake. Smoothing it once here fixes all fifteen,
     * and is the only place that can, because the spikiness is in the source.
     */
    let velRaw = 0
    let velSmooth = 0
    lenis.on('scroll', (e: { velocity: number }) => {
      velRaw = e.velocity
    })

    /**
     * Everything except velocity is read from the document itself, once a
     * frame, rather than from Lenis's scroll event. The event only fires while
     * Lenis is animating, so anything that moves the page another way — a
     * keyboard Home/End, a fragment link, a restored scroll position, a
     * programmatic scrollTo — used to leave the whole site frozen on the last
     * position Lenis happened to report: right chapter on screen, wrong camera,
     * wrong copy, wrong readout.
     */
    let rafId = 0
    let lastT = 0
    /**
     * Time constant for both the decay of the raw reading and the chase toward
     * it. Expressed per second, not per frame: a per-frame coefficient damps
     * twice as hard on a 120Hz display and half as hard on a machine dropping
     * to 30fps, which is exactly when the shake is worst and the smoothing is
     * needed most. exp(-9 dt) is 0.86 at 60fps, so the curve is unchanged
     * there and now holds at any refresh rate.
     */
    const VEL_LAMBDA = 9

    function raf(time: number) {
      lenis.raf(time)
      const dt = lastT ? Math.min(0.1, (time - lastT) / 1000) : 1 / 60
      lastT = time
      const k = Math.exp(-VEL_LAMBDA * dt)
      // Decay the raw reading as well as chasing it, so the smoothed value
      // settles to a true zero when the scroll stops rather than freezing on
      // whatever the last event happened to carry.
      velRaw *= k
      velSmooth += (velRaw - velSmooth) * (1 - k)
      if (Math.abs(velSmooth) < 0.05) velSmooth = 0

      const vh = window.innerHeight
      const scroll = window.scrollY
      const max = document.documentElement.scrollHeight - vh
      const progress = max > 0 ? Math.min(1, Math.max(0, scroll / max)) : 0
      const prev = peek()
      const cs = updateChapters(scroll, vh)
      const chapter = cs ? cs.index : prev.chapter

      /**
       * The chapter script writes night, spin and view once, on the frame the
       * chapter turns over — never continuously. They are also the configurator's
       * switches, and a visitor who flicks the lights on mid-chapter is entitled
       * to keep them on until the story next has an opinion.
       */
      if (chapter !== prev.chapter) {
        const night = chapter === SHOTS.length - 1
        audio.setNight(night)
        set({
          night,
          spin: chapter >= 1,
          // chapter 02 is about how the body is built — show the blueprint
          ...(viewLocked ? null : { view: chapter === 1 ? ('wire' as const) : ('render' as const) }),
        })
      }
      set({
        progress,
        scrollVelocity: velSmooth,
        chapter,
        chapterFloat: cs ? cs.float : prev.chapterFloat,
        entered: progress > 0.01 || prev.entered,
      })
      if (progress !== prev.progress) audio.setScroll(progress)
      if (prev.rain) audio.updateRain(prev.launching ? 500 : velSmooth)

      rafId = requestAnimationFrame(raf)
    }
    rafId = requestAnimationFrame(raf)

    // The pinned stages are measured in page coordinates, so anything that
    // reflows the page invalidates them.
    const onResize = () => remeasure()
    window.addEventListener('resize', onResize)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', onResize)
      lenis.destroy()
    }
  }, [])
}

export function App() {
  useScrollDriver()
  const rain = useStore(s => s.rain)
  useEffect(() => { audio.setRain(rain) }, [rain])

  return (
    <>
      <div className="stage">
        <Canvas
          shadows
          dpr={[1, 2]}
          gl={{ antialias: false, powerPreference: 'high-performance' }}
          camera={{ position: SHOTS[0].pos, fov: SHOTS[0].fov, near: 0.1, far: 120 }}
          onCreated={({ gl, scene }) => {
            // The body sweeps into existence behind a clip plane on load.
            gl.localClippingEnabled = true
            gl.toneMapping = THREE.ACESFilmicToneMapping
            gl.toneMappingExposure = 1.0
            scene.fog = new THREE.FogExp2('#05060a', 0.016)
          }}
        >
          <Suspense fallback={null}>
            <Studio />
            <ScannerLight />
            <Car />
            <Exhaust />
            <Effects />
            <WeldingSparks />
            <CyberRain />
            <CyberDust />
            <TireSmoke />
            <Hyperspace />
            <FloorDust />
            <Preload all />
          </Suspense>
          <Rig />
        </Canvas>
        <LoadFlag />
      </div>
      <Overlay />
      <div className="grain" aria-hidden />
    </>
  )
}
