import { useEffect, useRef, useState } from 'react'

const GIFS = Object.values(
  import.meta.glob('../assets/bouncing/*.gif', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)
const IMAGE_SIZE = 120
const SPEED = 110

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function nextGifIndex(currentIndex) {
  const choices = GIFS.map((_, index) => index).filter((index) => index !== currentIndex)
  return choices[Math.floor(Math.random() * choices.length)]
}

export default function BouncingBackdrop() {
  const imageRef = useRef(null)
  const frameRef = useRef(null)
  const lastTimeRef = useRef(null)
  const positionRef = useRef({ x: 0, y: 0 })
  const directionRef = useRef({ x: 1, y: 1 })
  const loadedRef = useRef(new Set())
  const [gifIndex, setGifIndex] = useState(() => Math.floor(Math.random() * GIFS.length))
  const gifIndexRef = useRef(gifIndex)

  useEffect(() => {
    if (GIFS.length < 2 || prefersReducedMotion()) {
      return undefined
    }

    let active = true
    const initialIndex = gifIndexRef.current
    const image = imageRef.current
    const preload = (index) =>
      new Promise((resolve) => {
        if (loadedRef.current.has(index)) {
          resolve()
          return
        }

        const nextImage = new Image()
        nextImage.onload = () => {
          loadedRef.current.add(index)
          resolve()
        }
        nextImage.onerror = resolve
        nextImage.src = GIFS[index]
      })

    loadedRef.current.add(initialIndex)
    preload((initialIndex + 1) % GIFS.length)
    positionRef.current = {
      x: Math.random() * Math.max(0, window.innerWidth - IMAGE_SIZE),
      y: Math.random() * Math.max(0, window.innerHeight - IMAGE_SIZE),
    }
    directionRef.current = {
      x: Math.random() < 0.5 ? -1 : 1,
      y: Math.random() < 0.5 ? -1 : 1,
    }

    function update(time) {
      if (!active) {
        return
      }

      const previousTime = lastTimeRef.current ?? time
      const delta = Math.min((time - previousTime) / 1000, 0.064)
      lastTimeRef.current = time
      const maxX = Math.max(0, window.innerWidth - IMAGE_SIZE)
      const maxY = Math.max(0, window.innerHeight - IMAGE_SIZE)
      const position = positionRef.current
      const direction = directionRef.current

      position.x += direction.x * SPEED * delta
      position.y += direction.y * SPEED * delta

      const hitX = position.x <= 0 || position.x >= maxX
      const hitY = position.y <= 0 || position.y >= maxY

      if (hitX || hitY) {
        position.x = Math.min(maxX, Math.max(0, position.x))
        position.y = Math.min(maxY, Math.max(0, position.y))
        if (hitX) direction.x *= -1
        if (hitY) direction.y *= -1

        const nextIndex = nextGifIndex(gifIndexRef.current)
        preload(nextIndex).then(() => {
          if (active) {
            gifIndexRef.current = nextIndex
            setGifIndex(nextIndex)
          }
        })
      }

      if (image) {
        image.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`
      }
      frameRef.current = window.requestAnimationFrame(update)
    }

    frameRef.current = window.requestAnimationFrame(update)

    function handleResize() {
      const position = positionRef.current
      position.x = Math.min(Math.max(0, position.x), Math.max(0, window.innerWidth - IMAGE_SIZE))
      position.y = Math.min(Math.max(0, position.y), Math.max(0, window.innerHeight - IMAGE_SIZE))
    }

    window.addEventListener('resize', handleResize)

    return () => {
      active = false
      window.cancelAnimationFrame(frameRef.current)
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  if (GIFS.length < 2 || prefersReducedMotion()) {
    return null
  }

  return (
    <div className="bouncing-backdrop" aria-hidden="true">
      <img
        ref={imageRef}
        src={GIFS[gifIndex]}
        alt=""
        width={IMAGE_SIZE}
        height={IMAGE_SIZE}
        data-gif-index={gifIndex}
      />
    </div>
  )
}
