import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { getTrackCurve, getTrackPoint, getTrackTangent } from './loginSceneTrack'

const CONFIG = {
  colors: {
    skyTop: '#91d8f5',
    skyBottom: '#eaf7e9',
    seaDeep: '#0f86d8',
    seaBright: '#19a7f0',
    seaFoam: '#ffffff',
    soil: '#8b5a35',
    grass: '#7ccf2e',
    sand: '#e9cf9a',
    stone: '#b8b3a8',
  },
  island: {
    pointCount: 28,
    radius: 4.25,
    radiusVariation: 0.22,
    topHeight: 0.62,
    soilDepth: 0.5,
    grassScale: 0.94,
    sandScale: 1.04,
    seed: 18021986,
  },
  water: {
    size: 44,
    waveHeight: 0.035,
    waveSpeed: 0.35,
    sparkleStrength: 0.28,
  },
  camera: {
    fov: 38,
    distance: 15,
    height: 10,
    islandOffsetX: 1.7,
    floatDegrees: 2.5,
    parallaxPercent: 0.02,
  },
  lighting: {
    hemisphereSky: '#d8f4ff',
    hemisphereGround: '#6e9d5f',
    sun: '#ffe2b5',
    intensity: 2.4,
    shadowMapSize: 1024,
  },
  quality: {
    maxDpr: 1.5,
    weakDpr: 1,
    weakCores: 4,
    mobileWidth: 768,
    fogNear: 15,
    fogFar: 34,
  },
  track: {
    ribbonWidth: 0.64,
    stoneCount: 42,
    stoneWidth: 0.42,
    stoneLength: 0.68,
    stoneHeight: 0.12,
  },
  motion: {
    cameraPeriod: 16000,
    mouseSmoothing: 0.045,
  },
}

const FALLBACK_URL = Object.values(
  import.meta.glob('../assets/login-scene/fallback.*', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
)[0]

function seededRandom(seed) {
  let value = seed >>> 0
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0
    return value / 4294967296
  }
}

function colorToHex(value) {
  return new THREE.Color(value)
}

function makeIslandPoints() {
  const random = seededRandom(CONFIG.island.seed)
  return Array.from({ length: CONFIG.island.pointCount }, (_, index) => {
    const angle = (index / CONFIG.island.pointCount) * Math.PI * 2
    const variation = 1 + (random() - 0.5) * CONFIG.island.radiusVariation
    return {
      x: Math.cos(angle) * CONFIG.island.radius * variation,
      y: Math.sin(angle) * CONFIG.island.radius * variation,
    }
  })
}

function makeTopGeometry(points, scale, z) {
  const geometry = new THREE.BufferGeometry()
  const positions = [0, 0, z]
  const colors = [0.52, 0.74, 0.28]

  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length]
    const localZ = z + Math.sin(index * 1.7) * 0.045
    positions.push(point.x * scale, point.y * scale, localZ)
    const blend = (Math.sin(index * 2.7) + 1) * 0.025
    colors.push(0.48 + blend, 0.72 + blend, 0.23 + blend)
    positions.push(next.x * scale, next.y * scale, localZ)
    colors.push(0.48 + blend, 0.72 + blend, 0.23 + blend)
  })

  const indices = []
  for (let index = 0; index < points.length; index += 1) {
    indices.push(0, 1 + index * 2, 1 + index * 2 + 1)
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function makeSideGeometry(points, scale, top, bottom) {
  const positions = []
  const indices = []

  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length]
    const offset = index * 4
    positions.push(
      point.x * scale,
      point.y * scale,
      top,
      point.x * scale,
      point.y * scale,
      bottom,
      next.x * scale,
      next.y * scale,
      top,
      next.x * scale,
      next.y * scale,
      bottom,
    )
    indices.push(offset, offset + 1, offset + 2, offset + 1, offset + 3, offset + 2)
  })

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function makeRibbonGeometry(curve, width) {
  const positions = []
  const indices = []
  const sampleCount = 128

  for (let index = 0; index < sampleCount; index += 1) {
    const t = index / sampleCount
    const point = getTrackPoint(t)
    const tangent = getTrackTangent(t)
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize().multiplyScalar(width / 2)
    positions.push(point.x - side.x, 0.69 + point.y * 0.015, point.z - side.z)
    positions.push(point.x + side.x, 0.69 + point.y * 0.015, point.z + side.z)
    const next = (index + 1) % sampleCount
    indices.push(index * 2, next * 2, index * 2 + 1, next * 2, next * 2 + 1, index * 2 + 1)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function disposeScene(scene) {
  scene.traverse((object) => {
    object.geometry?.dispose()
    if (Array.isArray(object.material)) {
      object.material.forEach((material) => material.dispose())
    } else {
      object.material?.dispose()
    }
  })
}

function makeScene(canvas, wrapper) {
  const narrow = window.innerWidth < CONFIG.quality.mobileWidth
  const weak = narrow || (navigator.hardwareConcurrency || 8) <= CONFIG.quality.weakCores
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, weak ? CONFIG.quality.weakDpr : CONFIG.quality.maxDpr))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = !weak
  renderer.shadowMap.type = THREE.PCFSoftShadowMap

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(CONFIG.colors.skyBottom, CONFIG.quality.fogNear, CONFIG.quality.fogFar)

  const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, 0.1, 100)
  const island = new THREE.Group()
  island.position.x = CONFIG.camera.islandOffsetX
  scene.add(island)

  const points = makeIslandPoints()
  const soil = new THREE.Mesh(
    makeSideGeometry(points, 1, CONFIG.island.topHeight, -CONFIG.island.soilDepth),
    new THREE.MeshStandardMaterial({ color: CONFIG.colors.soil, roughness: 0.92 }),
  )
  const grass = new THREE.Mesh(
    makeTopGeometry(points, CONFIG.island.grassScale, CONFIG.island.topHeight),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 }),
  )
  const sand = new THREE.Mesh(
    makeTopGeometry(points, CONFIG.island.sandScale, 0.2),
    new THREE.MeshStandardMaterial({ color: CONFIG.colors.sand, roughness: 0.98 }),
  )
  soil.castShadow = soil.receiveShadow = !weak
  grass.castShadow = grass.receiveShadow = !weak
  sand.receiveShadow = !weak
  island.add(soil, sand, grass)

  const cliffMaterial = new THREE.MeshStandardMaterial({ color: CONFIG.colors.stone, roughness: 0.98 })
  const cliffGeometry = new THREE.DodecahedronGeometry(0.4, 0)
  for (let index = 0; index < 5; index += 1) {
    const point = points[Math.floor(index * points.length / 5)]
    const rock = new THREE.Mesh(cliffGeometry, cliffMaterial)
    rock.position.set(point.x * 0.99, 0.05 + index * 0.18, point.y * 0.99)
    rock.scale.set(1.2, 0.55 + index * 0.08, 0.75)
    rock.castShadow = rock.receiveShadow = !weak
    island.add(rock)
  }

  const track = getTrackCurve()
  const ribbon = new THREE.Mesh(
    makeRibbonGeometry(track, CONFIG.track.ribbonWidth),
    new THREE.MeshStandardMaterial({ color: CONFIG.colors.sand, roughness: 0.98 }),
  )
  island.add(ribbon)

  const stoneMaterial = new THREE.MeshStandardMaterial({ color: CONFIG.colors.stone, roughness: 0.94 })
  const stones = new THREE.InstancedMesh(
    new THREE.BoxGeometry(CONFIG.track.stoneWidth, CONFIG.track.stoneHeight, CONFIG.track.stoneLength),
    stoneMaterial,
    CONFIG.track.stoneCount,
  )
  const stoneObject = new THREE.Object3D()
  for (let index = 0; index < CONFIG.track.stoneCount; index += 1) {
    const t = index / CONFIG.track.stoneCount
    const point = getTrackPoint(t)
    const tangent = getTrackTangent(t)
    stoneObject.position.set(point.x, 0.78 + point.y * 0.015, point.z)
    stoneObject.rotation.y = Math.atan2(tangent.x, tangent.z)
    stoneObject.scale.set(0.85 + (index % 3) * 0.12, 1, 0.8 + (index % 2) * 0.15)
    stoneObject.updateMatrix()
    stones.setMatrixAt(index, stoneObject.matrix)
  }
  stones.instanceMatrix.needsUpdate = true
  stones.castShadow = stones.receiveShadow = !weak
  island.add(stones)

  const waterMaterial = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: `
      uniform float time;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 transformed = position;
        transformed.z += sin(position.x * 1.2 + time) * ${CONFIG.water.waveHeight.toFixed(3)};
        transformed.z += cos(position.y * 1.4 + time * 0.8) * ${CONFIG.water.waveHeight.toFixed(3)};
        gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
      }
    `,
    fragmentShader: `
      uniform float time;
      varying vec2 vUv;
      void main() {
        float sparkle = pow(max(0.0, sin(vUv.x * 80.0 + time * 2.0) * sin(vUv.y * 65.0 - time)), 18.0);
        vec3 deep = vec3(${new THREE.Color(CONFIG.colors.seaDeep).r.toFixed(3)}, ${new THREE.Color(CONFIG.colors.seaDeep).g.toFixed(3)}, ${new THREE.Color(CONFIG.colors.seaDeep).b.toFixed(3)});
        vec3 bright = vec3(${new THREE.Color(CONFIG.colors.seaBright).r.toFixed(3)}, ${new THREE.Color(CONFIG.colors.seaBright).g.toFixed(3)}, ${new THREE.Color(CONFIG.colors.seaBright).b.toFixed(3)});
        vec3 color = mix(deep, bright, vUv.y) + sparkle * ${CONFIG.water.sparkleStrength.toFixed(3)};
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  })
  const water = new THREE.Mesh(new THREE.PlaneGeometry(CONFIG.water.size, CONFIG.water.size, 24, 24), waterMaterial)
  water.rotation.x = -Math.PI / 2
  water.position.y = -0.55
  scene.add(water)

  scene.add(new THREE.HemisphereLight(CONFIG.lighting.hemisphereSky, CONFIG.lighting.hemisphereGround, 1.55))
  const sunlight = new THREE.DirectionalLight(CONFIG.lighting.sun, CONFIG.lighting.intensity)
  sunlight.position.set(-8, 12, 7)
  sunlight.castShadow = !weak
  sunlight.shadow.mapSize.set(CONFIG.lighting.shadowMapSize, CONFIG.lighting.shadowMapSize)
  sunlight.shadow.camera.left = -12
  sunlight.shadow.camera.right = 12
  sunlight.shadow.camera.top = 12
  sunlight.shadow.camera.bottom = -12
  scene.add(sunlight)

  const resize = () => {
    const width = wrapper.clientWidth || window.innerWidth
    const height = wrapper.clientHeight || window.innerHeight
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  resize()

  return { renderer, scene, camera, water, island, resize, weak }
}

export default function LoginScene() {
  const wrapperRef = useRef(null)
  const canvasRef = useRef(null)

  useEffect(() => {
    const wrapper = wrapperRef.current
    const canvas = canvasRef.current
    if (!wrapper || !canvas) return undefined

    let resources
    let frameId = null
    let active = true
    let lastTime = null
    let elapsed = 0
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const mouse = { x: 0, y: 0, targetX: 0, targetY: 0 }

    const fallback = () => {
      if (!active) return
      if (resources) {
        disposeScene(resources.scene)
        resources.renderer.dispose()
      }
      wrapper.dataset.scene = 'fallback'
      if (FALLBACK_URL) wrapper.style.setProperty('--login-scene-fallback', `url("${FALLBACK_URL}")`)
      canvas.style.display = 'none'
    }

    try {
      const context = canvas.getContext('webgl2') || canvas.getContext('webgl')
      if (!context) {
        fallback()
        return () => {
          active = false
        }
      }
      resources = makeScene(canvas, wrapper)
    } catch {
      fallback()
      return () => {
        active = false
      }
    }

    const { renderer, scene, camera, water, island, resize, weak } = resources
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(wrapper)

    const onContextLost = (event) => {
      event.preventDefault()
      fallback()
    }
    canvas.addEventListener('webglcontextlost', onContextLost, false)

    const onMouseMove = (event) => {
      mouse.targetX = (event.clientX / window.innerWidth - 0.5) * CONFIG.camera.parallaxPercent
      mouse.targetY = (event.clientY / window.innerHeight - 0.5) * CONFIG.camera.parallaxPercent
    }
    if (!reduced) window.addEventListener('pointermove', onMouseMove, { passive: true })

    const render = (time) => {
      if (!active || document.hidden) {
        frameId = null
        return
      }
      const delta = Math.min((time - (lastTime ?? time)) / 1000, 0.05)
      lastTime = time
      elapsed += delta * 1000
      const seconds = elapsed / 1000
      if (!reduced) {
        mouse.x += (mouse.targetX - mouse.x) * CONFIG.motion.mouseSmoothing
        mouse.y += (mouse.targetY - mouse.y) * CONFIG.motion.mouseSmoothing
        camera.position.x = CONFIG.camera.islandOffsetX + Math.sin(seconds * Math.PI * 2 / (CONFIG.motion.cameraPeriod / 1000)) * 0.38 + mouse.x * 10
        camera.position.z = CONFIG.camera.distance + Math.cos(seconds * Math.PI * 2 / (CONFIG.motion.cameraPeriod / 1000)) * 0.18
        camera.position.y = CONFIG.camera.height + mouse.y * 6
        island.rotation.y = mouse.x * 0.35
      }
      camera.lookAt(CONFIG.camera.islandOffsetX, 0, 0)
      water.material.uniforms.time.value = seconds * CONFIG.water.waveSpeed
      renderer.render(scene, camera)
      if (wrapper.dataset.scene === 'loading') wrapper.dataset.scene = 'webgl'
      if (!reduced) frameId = requestAnimationFrame(render)
    }

    const onVisibilityChange = () => {
      if (!document.hidden && !reduced && frameId === null) {
        lastTime = null
        frameId = requestAnimationFrame(render)
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    frameId = requestAnimationFrame(render)

    return () => {
      active = false
      if (frameId !== null) cancelAnimationFrame(frameId)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pointermove', onMouseMove)
      resizeObserver.disconnect()
      canvas.removeEventListener('webglcontextlost', onContextLost)
      disposeScene(scene)
      renderer.dispose()
      if (weak) renderer.shadowMap.enabled = false
    }
  }, [])

  return (
    <div ref={wrapperRef} className="login-scene" data-scene="loading" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  )
}
