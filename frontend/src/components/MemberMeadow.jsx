import { useEffect, useRef, useState } from 'react'

const CONFIG = {
  horseCount: 13,
  desktopBaseHeight: 0.1,
  mobileBaseHeight: 0.08,
  desktopMinHeight: 72,
  desktopMaxHeight: 112,
  mobileMinHeight: 56,
  mobileMaxHeight: 86,
  farScale: 0.7,
  nearScale: 1.15,
  grassTop: 0.24,
  grassBottom: 0.91,
  mobileGrassTop: 0.28,
  mobileGrassBottom: 0.92,
  idleMin: 2000,
  idleMax: 8000,
  stepMin: 60,
  stepMax: 180,
  stepLengthRatio: 0.4,
  stepVariation: 0.15,
  hopDurationMin: 220,
  hopDurationMax: 320,
  jumpHeight: 0.17,
  hopStartAmplitude: 0.6,
  hopEndAmplitude: 0.6,
  wiggleMin: 1200,
  wiggleMax: 2600,
  saltoInterval: 10000,
  firstSalto: 5000,
  saltoDuration: 1200,
  saltoHeight: 0.5,
  saltoRotation: 360,
  shadowMinScale: 0.55,
  shadowMaxScale: 1,
  foregroundHeight: 42,
  mobileForegroundHeight: 30,
  narrowBreakpoint: 640,
}

const HORSES = Object.entries(
  import.meta.glob('../assets/member-meadow/horses/*.png', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, src]) => src)

const PEOPLE = Object.entries(
  import.meta.glob('../assets/cashier-meadow/people/*.{png,jpg,jpeg,webp}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, src]) => src)

const BACKGROUND = Object.values(
  import.meta.glob('../assets/member-meadow/*.png', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)[0]

const randomBetween = (min, max) => min + Math.random() * (max - min)
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const smoothstep = (value) => value * value * (3 - 2 * value)
const horseHeightFor = (viewport) => {
  const narrow = viewport.width <= CONFIG.narrowBreakpoint
  const baseHeight = (narrow ? CONFIG.mobileBaseHeight : CONFIG.desktopBaseHeight) * viewport.height
  const minHeight = narrow ? CONFIG.mobileMinHeight : CONFIG.desktopMinHeight
  const maxHeight = narrow ? CONFIG.mobileMaxHeight : CONFIG.desktopMaxHeight
  return clamp(baseHeight, minHeight, maxHeight)
}
const depthFor = (y, viewport) =>
  clamp(
    CONFIG.farScale + (y / viewport.height) * (CONFIG.nearScale - CONFIG.farScale),
    CONFIG.farScale,
    CONFIG.nearScale,
  )

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function layoutFor(viewport, index, deterministic) {
  const narrow = viewport.width <= CONFIG.narrowBreakpoint
  const top = narrow ? CONFIG.mobileGrassTop : CONFIG.grassTop
  const bottom = narrow ? CONFIG.mobileGrassBottom : CONFIG.grassBottom
  const y = deterministic
    ? top * viewport.height + ((index * 47) % Math.max(1, (bottom - top) * viewport.height))
    : randomBetween(top * viewport.height, bottom * viewport.height)

  return {
    x: deterministic ? ((index + 1) / (CONFIG.horseCount + 1)) * viewport.width : randomBetween(0, viewport.width),
    y: clamp(y, top * viewport.height, bottom * viewport.height),
  }
}

function createHorse(index, viewport, deterministic) {
  const position = layoutFor(viewport, index, deterministic)
  return {
    index,
    x: position.x,
    y: position.y,
    targetX: position.x,
    targetY: position.y,
    startX: position.x,
    startY: position.y,
    phase: 'idle',
    phaseTime: deterministic ? 0 : randomBetween(CONFIG.idleMin, CONFIG.idleMax),
    stepVariation: randomBetween(1 - CONFIG.stepVariation, 1 + CONFIG.stepVariation),
    wigglePeriod: randomBetween(CONFIG.wiggleMin, CONFIG.wiggleMax),
    wiggleTime: randomBetween(0, CONFIG.wiggleMax),
    facing: deterministic ? (index % 2 === 0 ? 'left' : 'right') : Math.random() < 0.5 ? 'left' : 'right',
    depth: 0.7,
    saltoTime: 0,
    saltoDirection: Math.random() < 0.5 ? -1 : 1,
  }
}

function nextTarget(horse, viewport) {
  const narrow = viewport.width <= CONFIG.narrowBreakpoint
  const top = (narrow ? CONFIG.mobileGrassTop : CONFIG.grassTop) * viewport.height
  const bottom = (narrow ? CONFIG.mobileGrassBottom : CONFIG.grassBottom) * viewport.height
  const distance = randomBetween(CONFIG.stepMin, CONFIG.stepMax)
  const direction = Math.random() < 0.5 ? -1 : 1
  const targetX = clamp(horse.x + direction * distance, 0, viewport.width)
  const targetY = randomBetween(top, bottom)
  const distanceTravelled = Math.hypot(targetX - horse.x, targetY - horse.y)
  const stepLength =
    horseHeightFor(viewport) *
    depthFor(horse.y, viewport) *
    CONFIG.stepLengthRatio *
    horse.stepVariation
  const hopCount = Math.max(2, Math.round(distanceTravelled / stepLength))

  horse.startX = horse.x
  horse.startY = horse.y
  horse.targetX = targetX
  horse.targetY = targetY
  horse.hopCount = hopCount
  horse.hopDuration = randomBetween(CONFIG.hopDurationMin, CONFIG.hopDurationMax)
  horse.hopLength = distanceTravelled / hopCount
  horse.hopDistance = distanceTravelled
  horse.phaseTime = hopCount * horse.hopDuration
  horse.phaseElapsed = 0
  horse.hopProgress = 0
  horse.hopAmplitude = CONFIG.hopStartAmplitude
  horse.phase = 'walk'
  horse.facing = targetX >= horse.x ? 'right' : 'left'
}

export default function MemberMeadow({ variant = 'horse' }) {
  const sprites = variant === 'people' ? PEOPLE : HORSES
  const horseRefs = useRef([])
  const shadowRefs = useRef([])
  const horsesRef = useRef([])
  const frameRef = useRef(null)
  const lastTimeRef = useRef(null)
  const elapsedRef = useRef(0)
  const nextSaltoRef = useRef(CONFIG.firstSalto)
  const previousSaltoRef = useRef(-1)
  const viewportRef = useRef({ width: window.innerWidth, height: window.innerHeight })
  const [imagesReady, setImagesReady] = useState(sprites.length === 0)

  useEffect(() => {
    const viewport = viewportRef.current
    const deterministic = reducedMotion()
    horsesRef.current = Array.from(
      { length: CONFIG.horseCount },
      (_, index) => createHorse(index, viewport, deterministic),
    )

    if (sprites.length > 0) {
      Promise.all(
        sprites.map(
          (src) =>
            new Promise((resolve) => {
              const image = new Image()
              image.onload = resolve
              image.onerror = resolve
              image.src = src
            }),
        ),
      ).then(() => setImagesReady(true))
    }

    function chooseSalto() {
      const available = horsesRef.current.filter(
        (horse) => horse.phase !== 'salto' && horse.index !== previousSaltoRef.current,
      )
      if (available.length === 0) return
      const horse = available[Math.floor(Math.random() * available.length)]
      horse.phase = 'salto'
      horse.saltoTime = 0
      horse.saltoX = horse.x
      horse.saltoY = horse.y
      previousSaltoRef.current = horse.index
    }

    function applyVisual(horse, now) {
      const element = horseRefs.current[horse.index]
      const shadow = shadowRefs.current[horse.index]
      if (!element || !shadow) return

      const viewport = viewportRef.current
      const height = horseHeightFor(viewport)
      const depth = depthFor(horse.y, viewport)
      horse.depth = depth
      const walkJump =
        horse.phase === 'walk'
          ? Math.sin(horse.hopProgress * Math.PI) *
            height *
            CONFIG.jumpHeight *
            horse.hopAmplitude
          : 0
      const wiggle = Math.sin((horse.wiggleTime / horse.wigglePeriod) * Math.PI * 2)
      const wiggleScaleX = 1 + wiggle * 0.055
      const wiggleScaleY = 1 - wiggle * 0.045
      const wiggleSkew = wiggle * 1.8
      let lift = walkJump
      let rotation = Math.sin((horse.wiggleTime / horse.wigglePeriod) * Math.PI * 2) * 1.5
      let scaleX = wiggleScaleX
      let scaleY = wiggleScaleY
      let saltoRotation = 0

      if (horse.phase === 'walk') {
        const air = Math.sin(horse.hopProgress * Math.PI)
        const landing = clamp((horse.hopProgress - 0.75) / 0.25, 0, 1)
        rotation += Math.sin(horse.hopProgress * Math.PI) * 4
        scaleX *= 1 - air * 0.05 + landing * 0.08
        scaleY *= 1 + air * 0.08 - landing * 0.08
      }

      if (horse.phase === 'salto') {
        const progress = clamp(horse.saltoTime / CONFIG.saltoDuration, 0, 1)
        lift = Math.sin(progress * Math.PI) * height * CONFIG.saltoHeight
        saltoRotation = horse.saltoDirection * CONFIG.saltoRotation * progress
        if (progress < 0.12 || progress > 0.88) {
          scaleX = 1.12
          scaleY = 0.88
        }
      }

      const positionX = horse.phase === 'salto' ? horse.saltoX : horse.x
      const positionY = horse.phase === 'salto' ? horse.saltoY : horse.y
      const footY = positionY - height * 0.875
      element.style.transform = `translate3d(${positionX}px, ${footY - lift}px, 0) scale(${depth})`
      element.style.zIndex = String(Math.round(horse.y))
      element.dataset.state = horse.phase
      element.dataset.facing = horse.facing
      if (horse.phase === 'walk') {
        element.dataset.hopCount = String(horse.hopCount)
        element.dataset.hopMs = String(Math.round(horse.hopDuration))
        element.dataset.hopDistance = String(horse.hopDistance)
      } else {
        delete element.dataset.hopCount
        delete element.dataset.hopMs
        delete element.dataset.hopDistance
      }
      element.style.setProperty('--horse-height', `${height}px`)

      const facing = element.firstElementChild
      if (facing) {
        facing.style.transform = `scaleX(${horse.facing === 'right' ? -1 : 1})`
      }
      const body = facing?.firstElementChild
      if (body) {
        body.style.transform = `translate3d(0, 0, 0) rotate(${rotation + saltoRotation}deg) skewX(${wiggleSkew}deg) scale(${scaleX}, ${scaleY})`
      }

      const shadowScale = (1 - lift / Math.max(1, height * CONFIG.saltoHeight)) * depth
      shadow.style.transform = `translate3d(${positionX}px, ${positionY + 3}px, 0) scale(${shadowScale})`
      shadow.style.opacity = String(clamp(0.16 - lift / Math.max(1, height * 3), 0.03, 0.16))
      shadow.style.zIndex = String(Math.round(horse.y) - 1)
      void now
    }

    function frame(now) {
      if (!lastTimeRef.current) lastTimeRef.current = now
      const delta = Math.min(now - lastTimeRef.current, 50)
      lastTimeRef.current = now

      if (document.hidden) {
        frameRef.current = requestAnimationFrame(frame)
        return
      }

      elapsedRef.current += delta
      if (!deterministic && elapsedRef.current >= nextSaltoRef.current) {
        chooseSalto()
        nextSaltoRef.current += CONFIG.saltoInterval
      }

      for (const horse of horsesRef.current) {
        if (!deterministic) horse.wiggleTime += delta
        if (horse.phase === 'salto') {
          horse.saltoTime += delta
          if (horse.saltoTime >= CONFIG.saltoDuration) {
            horse.phase = 'idle'
            horse.phaseTime = randomBetween(CONFIG.idleMin, CONFIG.idleMax)
          }
        } else if (horse.phase === 'idle') {
          horse.phaseTime -= delta
          if (!deterministic && horse.phaseTime <= 0) nextTarget(horse, viewportRef.current)
        } else if (horse.phase === 'walk') {
          horse.phaseElapsed = (horse.phaseElapsed || 0) + delta
          const totalProgress = clamp(horse.phaseElapsed / horse.phaseTime, 0, 1)
          const completedHops = Math.min(horse.hopCount, Math.floor(horse.phaseElapsed / horse.hopDuration))
          const hopProgress =
            completedHops >= horse.hopCount
              ? 1
              : clamp((horse.phaseElapsed - completedHops * horse.hopDuration) / horse.hopDuration, 0, 1)
          const distanceProgress =
            (completedHops + smoothstep(hopProgress)) / horse.hopCount
          horse.hopProgress = hopProgress
          horse.hopAmplitude =
            completedHops === 0
              ? CONFIG.hopStartAmplitude
              : completedHops === horse.hopCount - 1
                ? CONFIG.hopEndAmplitude
                : 1
          horse.x = horse.startX + (horse.targetX - horse.startX) * distanceProgress
          horse.y = horse.startY + (horse.targetY - horse.startY) * distanceProgress
          if (totalProgress >= 1) {
            horse.x = horse.targetX
            horse.y = horse.targetY
            horse.phase = 'idle'
            horse.phaseTime = randomBetween(CONFIG.idleMin, CONFIG.idleMax)
            horse.phaseElapsed = 0
            horse.hopProgress = 0
          }
        }
        applyVisual(horse, now)
      }

      frameRef.current = requestAnimationFrame(frame)
    }

    function resize() {
      viewportRef.current = { width: window.innerWidth, height: window.innerHeight }
      for (const horse of horsesRef.current) {
        horse.x = clamp(horse.x, 0, window.innerWidth)
        horse.targetX = clamp(horse.targetX, 0, window.innerWidth)
        horse.y = clamp(horse.y, 0, window.innerHeight)
        horse.targetY = clamp(horse.targetY, 0, window.innerHeight)
      }
    }

    window.addEventListener('resize', resize)
    frameRef.current = requestAnimationFrame(frame)
    return () => {
      window.removeEventListener('resize', resize)
      window.cancelAnimationFrame(frameRef.current)
    }
  }, [sprites])

  return (
    <div
      className="member-meadow"
      data-meadow
      aria-hidden="true"
      style={BACKGROUND ? { '--meadow-background': `url(${BACKGROUND})` } : undefined}
    >
      <div className="member-meadow-horses">
        {sprites.length > 0 &&
          Array.from({ length: CONFIG.horseCount }, (_, index) => (
            <div
              className={`member-meadow-horse${imagesReady ? ' member-meadow-horse-ready' : ''}`}
              data-horse
              data-state="idle"
              data-facing="left"
              key={index}
              ref={(node) => {
                horseRefs.current[index] = node
              }}
            >
              <span className="member-meadow-horse-facing">
                <span className="member-meadow-horse-body">
                  <img
                    src={sprites[index % sprites.length]}
                    alt=""
                    draggable="false"
                    decoding="async"
                  />
                </span>
              </span>
            </div>
          ))}
      </div>
      <div className="member-meadow-shadows">
        {sprites.length > 0 &&
          Array.from({ length: CONFIG.horseCount }, (_, index) => (
            <span
              className="member-meadow-shadow"
              key={index}
              ref={(node) => {
                shadowRefs.current[index] = node
              }}
            />
          ))}
      </div>
      <div className="member-meadow-grass member-meadow-grass-back" />
      <div className="member-meadow-grass member-meadow-grass-front" />
    </div>
  )
}
