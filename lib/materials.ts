import * as THREE from 'three'

/** Uniform thời gian dùng chung cho mọi shader tuỳ biến (cập nhật bởi <TimeTicker/>) */
export const globalUniforms = {
  uTime: { value: 0 },
}

export interface Enhance {
  /** phủ tuyết lên các mặt hướng lên (0 = tắt) */
  snow?: number
  /** biên độ gió lay (đơn vị/ (đơn vị chiều cao)^2) */
  wind?: number
  /** lấp lánh kim tuyến trên tuyết */
  sparkle?: number
  snowColor?: string
}

const GLSL_HASH = /* glsl */ `
  float eh_hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float eh_noise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(eh_hash(i), eh_hash(i + vec3(1,0,0)), f.x), mix(eh_hash(i + vec3(0,1,0)), eh_hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(eh_hash(i + vec3(0,0,1)), eh_hash(i + vec3(1,0,1)), f.x), mix(eh_hash(i + vec3(0,1,1)), eh_hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
`

/**
 * Nâng cấp vật liệu chuẩn của three.js bằng onBeforeCompile:
 *  - tuyết đọng theo pháp tuyến thế giới (mặt hướng lên) + nhiễu để mép tuyết tự nhiên
 *  - gió lay đỉnh cây (hỗ trợ InstancedMesh, lệch pha theo vị trí từng cây)
 *  - lấp lánh như tinh thể băng, đổi theo góc nhìn camera
 */
export function enhance<T extends THREE.MeshStandardMaterial>(mat: T, o: Enhance): T {
  const snow = o.snow ?? 0
  const wind = o.wind ?? 0
  const sparkle = o.sparkle ?? 0
  const snowColor = new THREE.Color(o.snowColor ?? '#f2f6ff')

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = globalUniforms.uTime
    shader.uniforms.uSnow = { value: snow }
    shader.uniforms.uWind = { value: wind }
    shader.uniforms.uSparkle = { value: sparkle }
    shader.uniforms.uSnowColor = { value: snowColor }

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime; uniform float uWind;
        varying vec3 vEhWorld;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if (uWind > 0.0) {
          #ifdef USE_INSTANCING
            vec2 seed = instanceMatrix[3].xz;
          #else
            vec2 seed = modelMatrix[3].xz;
          #endif
          float h = max(transformed.y, 0.0);
          float sway = sin(uTime * 1.1 + seed.x * 0.21 + seed.y * 0.17) + 0.35 * sin(uTime * 2.7 + seed.x);
          transformed.x += sway * uWind * h * h;
          transformed.z += cos(uTime * 0.9 + seed.y * 0.23) * uWind * 0.6 * h * h;
        }`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        #ifdef USE_INSTANCING
          vEhWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        #else
          vEhWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        #endif`,
      )

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uSnow; uniform float uSparkle; uniform vec3 uSnowColor;
        varying vec3 vEhWorld;
        ${GLSL_HASH}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float ehSnow = 0.0;
        if (uSnow > 0.0) {
          vec3 wN = inverseTransformDirection(normal, viewMatrix);
          float n = eh_noise(vEhWorld * 3.1) * 0.6 + eh_noise(vEhWorld * 11.0) * 0.4;
          ehSnow = smoothstep(0.55, 0.85, wN.y * 0.75 + n * 0.55) * uSnow;
          diffuseColor.rgb = mix(diffuseColor.rgb, uSnowColor, ehSnow);
          roughnessFactor = mix(roughnessFactor, 0.75, ehSnow);
          metalnessFactor = mix(metalnessFactor, 0.0, ehSnow);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uSparkle > 0.0) {
          vec3 cell = floor(vEhWorld * 38.0);
          float h = eh_hash(cell + floor(cameraPosition * 1.7));
          float glint = step(0.9965, h) * (0.4 + 0.6 * eh_hash(cell * 1.7));
          float facing = (uSnow > 0.0) ? ehSnow : 1.0;
          totalEmissiveRadiance += vec3(0.85, 0.92, 1.0) * glint * uSparkle * facing;
        }`,
      )
  }
  // khoá cache shader theo cấu hình để three không dùng nhầm chương trình
  mat.customProgramCacheKey = () => `eh-${snow}-${wind}-${sparkle}`
  return mat
}

// ------------------------------------------------------- texture thủ tục ----
const isBrowser = typeof document !== 'undefined'

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  if (!isBrowser) return new THREE.Texture()
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 8
  return t
}

/** Vân gỗ ghép ván ngang (tường nhà gỗ) */
export function woodPlankTexture(base = '#6b4630') {
  return canvasTexture(512, 512, (g) => {
    g.fillStyle = base
    g.fillRect(0, 0, 512, 512)
    const rows = 8
    for (let r = 0; r < rows; r++) {
      const y = (r * 512) / rows
      const shade = 0.75 + Math.random() * 0.35
      g.fillStyle = `rgba(0,0,0,${0.35 - shade * 0.25})`
      g.fillRect(0, y, 512, 512 / rows)
      // thớ gỗ
      for (let k = 0; k < 40; k++) {
        g.strokeStyle = `rgba(${Math.random() > 0.5 ? '30,15,5' : '140,95,60'},${0.08 + Math.random() * 0.12})`
        g.lineWidth = 1 + Math.random() * 2
        g.beginPath()
        const yy = y + Math.random() * (512 / rows)
        g.moveTo(0, yy)
        for (let x = 0; x <= 512; x += 32) g.lineTo(x, yy + Math.sin(x * 0.02 + k) * 2)
        g.stroke()
      }
      // khe ván + mắt gỗ
      g.fillStyle = 'rgba(15,6,2,0.85)'
      g.fillRect(0, y, 512, 4)
      if (Math.random() > 0.4) {
        const kx = Math.random() * 512
        const grd = g.createRadialGradient(kx, y + 32, 1, kx, y + 32, 10)
        grd.addColorStop(0, 'rgba(25,10,4,0.9)')
        grd.addColorStop(1, 'rgba(25,10,4,0)')
        g.fillStyle = grd
        g.fillRect(kx - 12, y + 20, 24, 24)
      }
    }
  })
}

/** Ngói lợp mái */
export function shingleTexture(base = '#3a2a2e') {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = base
    g.fillRect(0, 0, 256, 256)
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 9; c++) {
        const x = c * 32 - (r % 2) * 16
        const y = r * 32
        const l = 0.75 + Math.random() * 0.4
        g.fillStyle = `rgba(${Math.round(70 * l)},${Math.round(48 * l)},${Math.round(52 * l)},1)`
        g.beginPath()
        g.roundRect(x + 1, y + 1, 30, 30, [0, 0, 10, 10])
        g.fill()
        g.fillStyle = 'rgba(0,0,0,0.35)'
        g.fillRect(x + 1, y + 26, 30, 5)
      }
    }
  })
}

/** Đá xây (ống khói, móng nhà) */
export function stoneTexture() {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#2b2a30'
    g.fillRect(0, 0, 256, 256)
    for (let r = 0; r < 6; r++)
      for (let c = 0; c < 5; c++) {
        const w = 44 + Math.random() * 14
        const x = c * 52 + (r % 2) * 22 - 10
        const y = r * 43
        const l = 70 + Math.random() * 50
        g.fillStyle = `rgb(${l},${l - 4},${l + 6})`
        g.beginPath()
        g.roundRect(x + 3, y + 3, w - 6, 37, 9)
        g.fill()
      }
  })
}

/** Ô cửa sổ phát sáng ấm áp có rèm */
export function windowGlowTexture() {
  return canvasTexture(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 80, 5, 64, 70, 90)
    grd.addColorStop(0, '#fff1c4')
    grd.addColorStop(0.5, '#ffb760')
    grd.addColorStop(1, '#b8501c')
    g.fillStyle = grd
    g.fillRect(0, 0, 128, 128)
    g.fillStyle = 'rgba(140,30,40,0.85)'
    g.beginPath()
    g.moveTo(0, 0)
    g.quadraticCurveTo(30, 60, 8, 128)
    g.lineTo(0, 128)
    g.fill()
    g.beginPath()
    g.moveTo(128, 0)
    g.quadraticCurveTo(98, 60, 120, 128)
    g.lineTo(128, 128)
    g.fill()
  })
}

/** Giấy gói quà có hoạ tiết */
export function wrappingTexture(bg: string, fg: string, pattern: 'dots' | 'stripes' | 'stars' | 'trees' | 'snow') {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = bg
    g.fillRect(0, 0, 256, 256)
    g.fillStyle = fg
    g.strokeStyle = fg
    if (pattern === 'dots') {
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        g.beginPath()
        g.arc(x * 32 + (y % 2) * 16 + 8, y * 32 + 16, 6, 0, Math.PI * 2)
        g.fill()
      }
    } else if (pattern === 'stripes') {
      g.lineWidth = 14
      for (let k = -256; k < 512; k += 40) {
        g.beginPath()
        g.moveTo(k, 0)
        g.lineTo(k + 256, 256)
        g.stroke()
      }
    } else {
      const glyph = pattern === 'stars' ? '★' : pattern === 'trees' ? '🎄' : '❄'
      g.font = '30px serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) g.fillText(glyph, x * 52 + (y % 2) * 26 + 13, y * 52 + 26)
    }
    // vân giấy
    for (let k = 0; k < 1200; k++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`
      g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2)
    }
  })
}

/** Sprite mềm (khói, hào quang) */
export function softSpriteTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  return canvasTexture(
    64,
    64,
    (g) => {
      const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32)
      grd.addColorStop(0, inner)
      grd.addColorStop(1, outer)
      g.fillStyle = grd
      g.fillRect(0, 0, 64, 64)
    },
    false,
  )
}
