'use client'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { FINALE_CHAPTER } from '@/lib/chapters'
import { audio } from '@/lib/audio'
import { fireworkBus } from '@/lib/bus'
import { useStore } from '@/lib/store'
import { terrainHeight } from '@/lib/terrain'

const MAX = 12000
const GRAVITY = 4.2

type Pattern = 'peony' | 'ring' | 'willow' | 'heart' | 'star' | 'palm'
const PATTERNS: Pattern[] = ['peony', 'peony', 'ring', 'willow', 'heart', 'star', 'palm']

const PALETTES: string[][] = [
  ['#ff3b4f', '#ffd36b'],
  ['#3bff7a', '#e8fff0'],
  ['#ffd36b', '#ffb02e'],
  ['#7ac8ff', '#ffffff'],
  ['#ff5bd1', '#ffd6f4'],
  ['#ff3b4f', '#3bff7a'],
  ['#ffffff', '#c8d6ff'],
]

interface Rocket {
  start: THREE.Vector3
  target: THREE.Vector3
  t: number
  dur: number
  pos: THREE.Vector3
}

const vertex = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute float aSize;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (220.0 / -mv.z);
  }
`
const fragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    if (vAlpha <= 0.001) discard;
    float d = length(gl_PointCoord - 0.5);
    float core = 1.0 - smoothstep(0.0, 0.5, d);
    float a = pow(core, 1.6) * vAlpha;
    gl_FragColor = vec4(vColor * a * 4.0, a);
  }
`

export default function Fireworks() {
  const dpr = useThree((s) => s.viewport.dpr)
  const camera = useThree((s) => s.camera)
  const flash = useRef<THREE.PointLight>(null)
  const rockets = useRef<Rocket[]>([])
  const autoTimer = useRef(0)
  const lastPhaseKey = useRef('')

  const sim = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(MAX * 3)
    const col = new Float32Array(MAX * 3)
    const alpha = new Float32Array(MAX)
    const size = new Float32Array(MAX)
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage))
    const mat = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uPixelRatio: { value: 1 } },
    })
    return {
      geometry: g,
      material: mat,
      pos,
      col,
      alpha,
      size,
      vel: new Float32Array(MAX * 3),
      life: new Float32Array(MAX),
      maxLife: new Float32Array(MAX),
      drag: new Float32Array(MAX),
      glitter: new Uint8Array(MAX),
      cursor: 0,
    }
  }, [])

  // ------------------------------------------------------------ helpers --
  const spawn = (p: THREE.Vector3, v: THREE.Vector3, color: THREE.Color, life: number, size: number, drag: number, glitter = false) => {
    const i = sim.cursor
    sim.cursor = (sim.cursor + 1) % MAX
    sim.pos.set([p.x, p.y, p.z], i * 3)
    sim.vel.set([v.x, v.y, v.z], i * 3)
    sim.col.set([color.r, color.g, color.b], i * 3)
    sim.life[i] = sim.maxLife[i] = life
    sim.size[i] = size
    sim.drag[i] = drag
    sim.glitter[i] = glitter ? 1 : 0
  }

  const explode = (at: THREE.Vector3) => {
    const pattern = PATTERNS[Math.floor(Math.random() * PATTERNS.length)]
    const pal = PALETTES[Math.floor(Math.random() * PALETTES.length)].map((c) => new THREE.Color(c))
    const v = new THREE.Vector3()
    const speed = 9 + Math.random() * 4
    const n = pattern === 'willow' ? 260 : 220
    // hướng mặt pháo về phía camera cho các hình phẳng (tim, sao)
    const face = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(camera.position, at, camera.up))
    const ringAxis = new THREE.Vector3().randomDirection()

    for (let k = 0; k < n; k++) {
      const c = pal[k % 2 === 0 ? 0 : 1]
      let life = 1.6 + Math.random() * 0.8
      let drag = 1.6
      let size = 1.1 + Math.random() * 0.6
      let glitter = Math.random() > 0.6
      switch (pattern) {
        case 'peony':
          v.randomDirection().multiplyScalar(speed * (0.85 + Math.random() * 0.15))
          break
        case 'ring': {
          const a = (k / n) * Math.PI * 2
          v.set(Math.cos(a), Math.sin(a), 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), ringAxis))
          v.multiplyScalar(speed)
          break
        }
        case 'willow':
          v.randomDirection().multiplyScalar(speed * 0.75 * (0.7 + Math.random() * 0.3))
          life = 3 + Math.random()
          drag = 2.4
          c.set('#ffc65c')
          glitter = true
          break
        case 'palm': {
          const arm = Math.floor(Math.random() * 7)
          const a = (arm / 7) * Math.PI * 2
          v.set(Math.cos(a) * 0.8, 0.5 + Math.random() * 0.15, Math.sin(a) * 0.8).normalize().multiplyScalar(speed * (0.5 + Math.random() * 0.5))
          life = 2.4
          break
        }
        case 'heart': {
          const t = (k / n) * Math.PI * 2
          const x = 16 * Math.pow(Math.sin(t), 3)
          const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
          v.set(x / 16, y / 16, (Math.random() - 0.5) * 0.1).applyQuaternion(face).multiplyScalar(speed * 0.9)
          c.set(k % 3 ? '#ff3b6b' : '#ffd6e4')
          drag = 1.9
          break
        }
        case 'star': {
          const t = (k / n) * 10
          const seg = Math.floor(t)
          const f = t - seg
          const r0 = seg % 2 === 0 ? 1 : 0.42
          const r1 = seg % 2 === 0 ? 0.42 : 1
          const a0 = (seg / 10) * Math.PI * 2 + Math.PI / 2
          const a1 = ((seg + 1) / 10) * Math.PI * 2 + Math.PI / 2
          const x = THREE.MathUtils.lerp(Math.cos(a0) * r0, Math.cos(a1) * r1, f)
          const y = THREE.MathUtils.lerp(Math.sin(a0) * r0, Math.sin(a1) * r1, f)
          v.set(x, y, 0).applyQuaternion(face).multiplyScalar(speed)
          c.set(k % 4 ? '#ffd36b' : '#ffffff')
          drag = 1.9
          break
        }
      }
      size *= pattern === 'willow' ? 0.9 : 1
      spawn(at, v, c, life, size, drag, glitter)
    }
    // lõi chớp sáng
    for (let k = 0; k < 30; k++) spawn(at, v.randomDirection().multiplyScalar(Math.random() * 2.5), new THREE.Color('#fff4d6'), 0.35, 3.5, 4)

    const l = flash.current!
    l.position.copy(at)
    l.color.copy(pal[0])
    l.intensity = 320
    audio?.boom(THREE.MathUtils.clamp(at.distanceTo(camera.position) / 90, 0, 1))
  }

  const launch = (target?: THREE.Vector3) => {
    const tgt =
      target?.clone() ??
      new THREE.Vector3((Math.random() - 0.5) * 50, 18 + Math.random() * 14, -28 + Math.random() * 20)
    const sx = tgt.x + (Math.random() - 0.5) * 6
    const sz = tgt.z + (Math.random() - 0.5) * 4
    const start = new THREE.Vector3(sx, terrainHeight(sx, sz) + 0.5, sz)
    rockets.current.push({ start, target: tgt, t: 0, dur: 1.1 + Math.random() * 0.5, pos: start.clone() })
    audio?.launch()
  }

  useEffect(() => fireworkBus.subscribe(launch), []) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------- simulation --
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const trailColor = useMemo(() => new THREE.Color('#ffb25c'), [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    sim.material.uniforms.uPixelRatio.value = dpr
    const st = useStore.getState()

    // tự động bắn: dồn dập ở finale, thưa hơn ở chế độ khám phá
    const key = `${st.phase}-${st.chapter}`
    const finale = st.phase === 'story' && st.chapter === FINALE_CHAPTER
    if (key !== lastPhaseKey.current) {
      lastPhaseKey.current = key
      if (finale) {
        autoTimer.current = 0.8
        for (let k = 0; k < 4; k++) setTimeout(() => launch(), 250 + k * 220)
      }
    }
    if (finale || st.phase === 'explore') {
      autoTimer.current -= dt
      if (autoTimer.current <= 0) {
        launch()
        autoTimer.current = finale ? 0.35 + Math.random() * 0.6 : 2.2 + Math.random() * 2.5
      }
    }

    // pháo đang bay lên
    rockets.current = rockets.current.filter((r) => {
      r.t += dt / r.dur
      const e = 1 - Math.pow(1 - Math.min(r.t, 1), 2.2)
      r.pos.lerpVectors(r.start, r.target, e)
      r.pos.x += Math.sin(r.t * 20) * 0.05
      for (let k = 0; k < 3; k++)
        spawn(r.pos, tmp.set((Math.random() - 0.5) * 0.6, -1.5 - Math.random(), (Math.random() - 0.5) * 0.6), trailColor, 0.45 + Math.random() * 0.3, 0.9, 2)
      if (r.t >= 1) {
        explode(r.target)
        return false
      }
      return true
    })

    // tích phân hạt
    for (let i = 0; i < MAX; i++) {
      if (sim.life[i] <= 0) {
        sim.alpha[i] = 0
        continue
      }
      sim.life[i] -= dt
      const i3 = i * 3
      const drag = Math.exp(-sim.drag[i] * dt)
      sim.vel[i3] *= drag
      sim.vel[i3 + 1] = sim.vel[i3 + 1] * drag - GRAVITY * dt
      sim.vel[i3 + 2] *= drag
      sim.pos[i3] += sim.vel[i3] * dt
      sim.pos[i3 + 1] += sim.vel[i3 + 1] * dt
      sim.pos[i3 + 2] += sim.vel[i3 + 2] * dt
      const k = Math.max(sim.life[i] / sim.maxLife[i], 0)
      let a = Math.pow(k, 1.3)
      if (sim.glitter[i] && k < 0.45) a *= Math.random() > 0.5 ? 1.6 : 0.15
      sim.alpha[i] = a
    }
    const g = sim.geometry.attributes
    g.position.needsUpdate = g.aColor.needsUpdate = g.aAlpha.needsUpdate = g.aSize.needsUpdate = true

    const l = flash.current!
    l.intensity *= Math.exp(-dt * 7)
  })

  return (
    <>
      <points geometry={sim.geometry} material={sim.material} frustumCulled={false} />
      <pointLight ref={flash} distance={90} decay={1.4} intensity={0} />
    </>
  )
}
