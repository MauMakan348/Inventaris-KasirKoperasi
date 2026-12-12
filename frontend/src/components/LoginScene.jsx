import { useEffect, useRef } from 'react'
import islandUrl from '../assets/login-scene/island.jpeg'

const CONFIG = {
  image: {
    aspectRatio: 1600 / 872,
    landBounds: { left: 0.16375, right: 0.9575, top: 0.04931, bottom: 0.94954 },
    edgeFeather: 0.07,
    maxViewportHeight: 0.94,
    rightMargin: 16,
    formGap: 24,
  },
  water: {
    baseColor: [0.035, 0.67, 0.94],
    deepColor: [0.02, 0.42, 0.82],
    rippleAmplitude: 0.0018,
    sparkleStrength: 0.34,
    foamStrength: 0.08,
    speed: 0.45,
  },
  vegetation: {
    waveAmplitude: 0.00115,
    gustAmplitude: 0.00055,
    speed: 0.42,
    tint: [1, 1, 1],
    strength: 1,
  },
  motion: {
    parallaxPixels: 6,
    smoothing: 0.08,
  },
  quality: {
    maxDpr: 1.5,
    weakDpr: 1,
    weakCores: 4,
    mobileWidth: 768,
  },
  shader: {
    waterHueMin: 0.43,
    waterHueMax: 0.62,
    waterSaturationMin: 0.28,
    vegetationSaturationMin: 0.22,
    vegetationGreenMargin: 0.06,
  },
}

function layoutScene(wrapper) {
  const width = wrapper.clientWidth || window.innerWidth
  const height = wrapper.clientHeight || window.innerHeight
  const card = wrapper.parentElement?.querySelector('.auth-card')
  const cardRight = card?.getBoundingClientRect().right || Math.min(420, width - 48) + 24
  const mobile = width < CONFIG.quality.mobileWidth
  const heightLimit = height * CONFIG.image.maxViewportHeight * CONFIG.image.aspectRatio
  const desktopWidthLimit =
    (width - CONFIG.image.rightMargin - cardRight - CONFIG.image.formGap) /
    (1 - CONFIG.image.landBounds.left)
  const imageWidth = mobile
    ? Math.min(width * 0.96, heightLimit)
    : Math.min(heightLimit, desktopWidthLimit)
  const imageHeight = imageWidth / CONFIG.image.aspectRatio
  const imageLeft = mobile ? (width - imageWidth) / 2 : width - CONFIG.image.rightMargin - imageWidth
  const imageTop = (height - imageHeight) / 2

  return {
    width,
    height,
    imageLeft,
    imageTop,
    imageWidth,
    imageHeight,
    mobile,
  }
}

function setLayoutStyles(wrapper, layout) {
  wrapper.style.setProperty('--login-image-left', `${layout.imageLeft}px`)
  wrapper.style.setProperty('--login-image-top', `${layout.imageTop}px`)
  wrapper.style.setProperty('--login-image-width', `${layout.imageWidth}px`)
  wrapper.style.setProperty('--login-image-height', `${layout.imageHeight}px`)
}

function analyzeImage(image) {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(image, 0, 0)
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
  let waterRed = 0
  let waterGreen = 0
  let waterBlue = 0
  let waterCount = 0

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const index = (y * canvas.width + x) * 4
      const red = pixels[index] / 255
      const green = pixels[index + 1] / 255
      const blue = pixels[index + 2] / 255
      const edge = x < canvas.width * 0.08 || x > canvas.width * 0.92 || y < canvas.height * 0.08 || y > canvas.height * 0.92
      if (edge && blue > red * 1.08 && blue > green * 0.98 && green > red * 1.05) {
        waterRed += red
        waterGreen += green
        waterBlue += blue
        waterCount += 1
      }
    }
  }

  if (!waterCount) return CONFIG.water.baseColor
  return [waterRed / waterCount, waterGreen / waterCount, waterBlue / waterCount]
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    throw new Error('Login scene shader compilation failed')
  }
  return shader
}

function createProgram(gl) {
  const vertex = compileShader(
    gl,
    gl.VERTEX_SHADER,
    `#version 300 es
      in vec2 position;
      out vec2 uv;
      void main() {
        uv = position * 0.5 + 0.5;
        gl_Position = vec4(position, 0.0, 1.0);
      }`,
  )
  const fragment = compileShader(
    gl,
    gl.FRAGMENT_SHADER,
    `#version 300 es
      precision highp float;
      uniform sampler2D imageTexture;
      uniform vec2 resolution;
      uniform vec4 imageRect;
      uniform vec3 waterBase;
      uniform vec3 waterDeep;
      uniform float time;
      uniform float rippleAmplitude;
      uniform float sparkleStrength;
      uniform float foamStrength;
      uniform float waterSpeed;
      uniform float vegetationWaveAmplitude;
      uniform float vegetationGustAmplitude;
      uniform float vegetationSpeed;
      uniform vec3 vegetationTint;
      uniform float vegetationStrength;
      uniform vec2 parallax;
      out vec4 fragmentColor;
      in vec2 uv;

      float hash(vec2 value) {
        return fract(sin(dot(value, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 value) {
        vec2 cell = floor(value);
        vec2 local = fract(value);
        local = local * local * (3.0 - 2.0 * local);
        return mix(
          mix(hash(cell), hash(cell + vec2(1.0, 0.0)), local.x),
          mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), local.x),
          local.y
        );
      }

      vec3 hsv(vec3 color) {
        float maximum = max(max(color.r, color.g), color.b);
        float minimum = min(min(color.r, color.g), color.b);
        float delta = maximum - minimum;
        float hue = 0.0;
        if (delta > 0.0001) {
          if (maximum == color.r) hue = mod((color.g - color.b) / delta, 6.0);
          else if (maximum == color.g) hue = (color.b - color.r) / delta + 2.0;
          else hue = (color.r - color.g) / delta + 4.0;
          hue /= 6.0;
          if (hue < 0.0) hue += 1.0;
        }
        return vec3(hue, delta / max(maximum, 0.0001), maximum);
      }

      float waterMask(vec3 color) {
        vec3 colorHsv = hsv(color);
        return smoothstep(0.18, 0.34, colorHsv.y) *
          smoothstep(${CONFIG.shader.waterHueMin.toFixed(3)}, ${CONFIG.shader.waterHueMin.toFixed(3)} + 0.03, colorHsv.x) *
          (1.0 - smoothstep(${CONFIG.shader.waterHueMax.toFixed(3)} - 0.04, ${CONFIG.shader.waterHueMax.toFixed(3)}, colorHsv.x)) *
          smoothstep(0.02, 0.12, color.b - color.r);
      }

      float vegetationMask(vec3 color) {
        vec3 colorHsv = hsv(color);
        float green = smoothstep(${CONFIG.shader.vegetationGreenMargin.toFixed(3)}, 0.16, color.g - max(color.r, color.b));
        float hue = smoothstep(0.18, 0.28, colorHsv.x) * (1.0 - smoothstep(0.46, 0.57, colorHsv.x));
        return green * hue * smoothstep(${CONFIG.shader.vegetationSaturationMin.toFixed(3)}, 0.42, colorHsv.y);
      }

      vec3 proceduralWater(vec2 coordinate) {
        float depth = smoothstep(0.0, 1.0, coordinate.y);
        float waves = noise(coordinate * 7.0 + time * waterSpeed);
        float sparkle = pow(max(0.0, noise(coordinate * 26.0 - time * waterSpeed * 1.7) - 0.72) * 3.57, 10.0);
        return mix(waterDeep, waterBase, 0.42 + depth * 0.5 + waves * 0.08) + sparkle * sparkleStrength;
      }

      void main() {
        vec2 screenUv = vec2(gl_FragCoord.x / resolution.x, 1.0 - gl_FragCoord.y / resolution.y);
        vec2 localUv = (screenUv - imageRect.xy - parallax / resolution) / imageRect.zw;
        bool inside = localUv.x >= 0.0 && localUv.x <= 1.0 && localUv.y >= 0.0 && localUv.y <= 1.0;
        vec3 outsideColor = proceduralWater(screenUv);
        vec3 color = outsideColor;

        if (inside) {
          vec3 source = texture(imageTexture, localUv).rgb;
          float sourceWater = waterMask(source);
          float vegetation = vegetationMask(source) * vegetationStrength;
          float wind = sin(localUv.x * 18.0 + time * vegetationSpeed) * vegetationWaveAmplitude;
          wind += sin(localUv.x * 41.0 - time * vegetationSpeed * 0.63 + localUv.y * 9.0) * vegetationGustAmplitude;
          wind += sin(time * vegetationSpeed * 0.17 + localUv.x * 3.0) * vegetationGustAmplitude * 0.5;
          vec2 animatedUv = localUv + vec2(wind * vegetation, 0.0);
          vec3 animatedSource = texture(imageTexture, animatedUv).rgb;
          float ripple = sin(localUv.x * 90.0 + time * waterSpeed) * sin(localUv.y * 71.0 - time * waterSpeed * 0.8);
          vec2 waterUv = localUv + vec2(ripple * rippleAmplitude * sourceWater, ripple * rippleAmplitude * 0.45 * sourceWater);
          vec3 animatedWater = texture(imageTexture, waterUv).rgb;
          float sparkle = pow(max(0.0, noise(localUv * 42.0 + time * waterSpeed) - 0.75) * 4.0, 11.0) * sparkleStrength;
          float foam = pow(max(0.0, noise(localUv * 18.0 + time * waterSpeed * 0.7) - 0.66) * 3.0, 6.0) * foamStrength;
          color = mix(animatedSource * vegetationTint, animatedWater + sparkle + foam, sourceWater);
          float edge = min(min(localUv.x, 1.0 - localUv.x), min(localUv.y, 1.0 - localUv.y));
          float feather = smoothstep(0.0, ${CONFIG.image.edgeFeather.toFixed(3)}, edge);
          color = mix(outsideColor, color, feather);
        }

        fragmentColor = vec4(color, 1.0);
      }`,
  )
  const program = gl.createProgram()
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    throw new Error('Login scene shader link failed')
  }
  return program
}

function createResources(canvas, image, waterBase, dpr, effectsEnabled) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: false })
  if (!gl) throw new Error('WebGL2 unavailable')

  const program = createProgram(gl)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)

  const position = gl.getAttribLocation(program, 'position')
  const uniforms = Object.fromEntries(
    [
      'imageTexture',
      'resolution',
      'imageRect',
      'waterBase',
      'waterDeep',
      'time',
      'rippleAmplitude',
      'sparkleStrength',
      'foamStrength',
      'waterSpeed',
      'vegetationWaveAmplitude',
      'vegetationGustAmplitude',
      'vegetationSpeed',
      'vegetationTint',
      'vegetationStrength',
      'parallax',
    ].map((name) => [name, gl.getUniformLocation(program, name)]),
  )
  const resize = (layout) => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, dpr)
    canvas.width = Math.max(1, Math.floor(layout.width * pixelRatio))
    canvas.height = Math.max(1, Math.floor(layout.height * pixelRatio))
    canvas.style.width = `${layout.width}px`
    canvas.style.height = `${layout.height}px`
    gl.viewport(0, 0, canvas.width, canvas.height)
  }
  const render = (layout, time, parallax) => {
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.uniform1i(uniforms.imageTexture, 0)
    gl.uniform2f(uniforms.resolution, canvas.width, canvas.height)
    gl.uniform4f(
      uniforms.imageRect,
      layout.imageLeft / layout.width,
      layout.imageTop / layout.height,
      layout.imageWidth / layout.width,
      layout.imageHeight / layout.height,
    )
    gl.uniform3fv(uniforms.waterBase, waterBase)
    gl.uniform3fv(uniforms.waterDeep, CONFIG.water.deepColor)
    gl.uniform1f(uniforms.time, time / 1000)
    gl.uniform1f(uniforms.rippleAmplitude, effectsEnabled ? CONFIG.water.rippleAmplitude : 0)
    gl.uniform1f(uniforms.sparkleStrength, effectsEnabled ? CONFIG.water.sparkleStrength : 0)
    gl.uniform1f(uniforms.foamStrength, effectsEnabled ? CONFIG.water.foamStrength : 0)
    gl.uniform1f(uniforms.waterSpeed, effectsEnabled ? CONFIG.water.speed : 0)
    gl.uniform1f(uniforms.vegetationWaveAmplitude, effectsEnabled ? CONFIG.vegetation.waveAmplitude : 0)
    gl.uniform1f(uniforms.vegetationGustAmplitude, effectsEnabled ? CONFIG.vegetation.gustAmplitude : 0)
    gl.uniform1f(uniforms.vegetationSpeed, effectsEnabled ? CONFIG.vegetation.speed : 0)
    gl.uniform3fv(uniforms.vegetationTint, CONFIG.vegetation.tint)
    gl.uniform1f(uniforms.vegetationStrength, CONFIG.vegetation.strength)
    gl.uniform2f(uniforms.parallax, parallax.x, parallax.y)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  return {
    gl,
    program,
    buffer,
    texture,
    resize,
    render,
    dispose() {
      gl.deleteTexture(texture)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  }
}

export default function LoginScene() {
  const wrapperRef = useRef(null)
  const canvasRef = useRef(null)

  useEffect(() => {
    const wrapper = wrapperRef.current
    const canvas = canvasRef.current
    if (!wrapper || !canvas) return undefined

    let active = true
    let frameId = null
    let resources = null
    let image = null
    let layout = null
    let waterBase = CONFIG.water.baseColor
    let reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let parallax = { x: 0, y: 0 }
    let targetParallax = { x: 0, y: 0 }

    const cleanupResources = () => {
      resources?.dispose()
      resources = null
    }
    const setFallback = () => {
      if (!active) return
      if (frameId !== null) cancelAnimationFrame(frameId)
      frameId = null
      cleanupResources()
      wrapper.dataset.scene = 'fallback'
    }
    const resize = () => {
      if (!image) return
      layout = layoutScene(wrapper)
      setLayoutStyles(wrapper, layout)
      resources?.resize(layout)
      if (resources && reduced) resources.render(layout, 0, parallax)
    }
    const render = (time) => {
      if (!active || document.hidden || !resources) {
        frameId = null
        return
      }
      parallax.x += (targetParallax.x - parallax.x) * CONFIG.motion.smoothing
      parallax.y += (targetParallax.y - parallax.y) * CONFIG.motion.smoothing
      resources.render(layout, time, parallax)
      if (wrapper.dataset.scene === 'loading') wrapper.dataset.scene = 'webgl'
      if (!reduced) frameId = requestAnimationFrame(render)
    }
    const startRenderer = () => {
      if (!image || !active) return
      try {
        const weak = window.innerWidth < CONFIG.quality.mobileWidth || (navigator.hardwareConcurrency || 8) <= CONFIG.quality.weakCores
        resources = createResources(
          canvas,
          image,
          waterBase,
          weak ? CONFIG.quality.weakDpr : CONFIG.quality.maxDpr,
          !weak,
        )
        resize()
        resources.render(layout, 0, parallax)
        wrapper.dataset.scene = 'webgl'
        if (!reduced) frameId = requestAnimationFrame(render)
      } catch {
        setFallback()
      }
    }
    const onContextLost = (event) => {
      event.preventDefault()
      setFallback()
    }
    const onContextRestored = () => {
      if (active && wrapper.dataset.scene === 'fallback') startRenderer()
    }
    const onMouseMove = (event) => {
      if (reduced) return
      targetParallax.x = (event.clientX / window.innerWidth - 0.5) * CONFIG.motion.parallaxPixels
      targetParallax.y = (event.clientY / window.innerHeight - 0.5) * CONFIG.motion.parallaxPixels
    }
    const onVisibilityChange = () => {
      if (!document.hidden && !reduced && resources && frameId === null) {
        frameId = requestAnimationFrame(render)
      }
    }
    const resizeObserver = new ResizeObserver(resize)

    canvas.addEventListener('webglcontextlost', onContextLost, false)
    canvas.addEventListener('webglcontextrestored', onContextRestored, false)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pointermove', onMouseMove, { passive: true })
    window.addEventListener('resize', resize)
    resizeObserver.observe(wrapper)
    image = new Image()
    image.decoding = 'async'
    image.onload = () => {
      waterBase = analyzeImage(image)
      layout = layoutScene(wrapper)
      setLayoutStyles(wrapper, layout)
      startRenderer()
    }
    image.onerror = setFallback
    image.src = islandUrl

    return () => {
      active = false
      if (frameId !== null) cancelAnimationFrame(frameId)
      resizeObserver.disconnect()
      canvas.removeEventListener('webglcontextlost', onContextLost)
      canvas.removeEventListener('webglcontextrestored', onContextRestored)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pointermove', onMouseMove)
      window.removeEventListener('resize', resize)
      cleanupResources()
    }
  }, [])

  return (
    <div ref={wrapperRef} className="login-scene" data-scene="loading" aria-hidden="true">
      <canvas ref={canvasRef} />
      <img className="login-scene-image" src={islandUrl} alt="" />
    </div>
  )
}
