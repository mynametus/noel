'use client'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { burstBus, BurstEvent } from '@/lib/bus'

const MAX = 2500

const vertex = /* glsl */ `
  attribute vec3 aColor;
  attribute float aLife;
  attribute float aSize;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vLife;
  void main() {
    vColor = aColor;
    vLife = aLife;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (80.0 / -mv.z) * (0.4 + 0.6 * aLife);
  }
`
const sparkleFrag = /* glsl */ `
  varying vec3 vColor;
  varying float vLife;
  void main() {
    if (vLife <= 0.0) discard;
    vec2 p = gl_PointCoord - 0.5;
    // ngôi sao 4 cánh lấp lánh
    float star = max(0.0, 1.0 - (abs(p.x) * 9.0 + abs(p.y))) + max(0.0, 1.0 - (abs(p.y) * 9.0 + abs(p.x)));
    float core = 1.0 - smoothstep(0.0, 0.25, length(p));
    float a = clamp(star * 0.8 + core, 0.0, 1.0) * vLife;
    gl_FragColor = vec4(vColor * 3.0 * a, a);
  }
`
const snowFrag = /* glsl */ `
  varying vec3 vColor;
  varying float vLife;
  void main() {
    if (vLife <= 0.0) discard;
    float d = length(gl_PointCoord - 0.5);
    float a = (1.0 - smoothstep(0.15, 0.5, d)) * min(vLife * 2.0, 1.0);
    gl_FragColor = vec4(vColor, a);
  }
`

function makeSystem(fragment: string, additive: boolean) {
  const g = new THREE.BufferGeometry()
  const attr = (n: number, size: number) => new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('position', attr(MAX, 3))
  g.setAttribute('aColor', attr(MAX, 3))
  g.setAttribute('aLife', attr(MAX, 1))
  g.setAttribute('aSize', attr(MAX, 1))
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uPixelRatio: { value: 1 } },
  })
  return { geometry: g, material, vel: new Float32Array(MAX * 3), decay: new Float32Array(MAX), cursor: 0 }
}
type Sys = ReturnType<typeof makeSystem>

/** Hệ hạt dùng chung: bụi tuyết (bóng tuyết vỡ, tiếp đất) và lấp lánh (chạm vật thể) */
export default function Bursts() {
  const dpr = useThree((s) => s.viewport.dpr)
  const sparkle = useMemo(() => makeSystem(sparkleFrag, true), [])
  const snow = useMemo(() => makeSystem(snowFrag, false), [])

  useEffect(
    () =>
      burstBus.subscribe((ev: BurstEvent) => {
        const sys = ev.kind === 'snow' ? snow : sparkle
        const col = new THREE.Color(ev.color ?? (ev.kind === 'snow' ? '#f2f6ff' : '#ffe2a8'))
        const n = ev.count ?? 30
        const sp = ev.speed ?? 3
        const pos = sys.geometry.attributes.position.array as Float32Array
        const c = sys.geometry.attributes.aColor.array as Float32Array
        const life = sys.geometry.attributes.aLife.array as Float32Array
        const size = sys.geometry.attributes.aSize.array as Float32Array
        const dir = new THREE.Vector3()
        for (let k = 0; k < n; k++) {
          const i = sys.cursor
          sys.cursor = (sys.cursor + 1) % MAX
          dir.randomDirection()
          if (ev.kind === 'snow') dir.y = Math.abs(dir.y) * 1.4 + 0.3
          dir.multiplyScalar(sp * (0.35 + Math.random() * 0.65))
          pos.set([ev.pos.x, ev.pos.y, ev.pos.z], i * 3)
          sys.vel.set([dir.x, dir.y, dir.z], i * 3)
          const tint = 0.85 + Math.random() * 0.3
          c.set([col.r * tint, col.g * tint, col.b * tint], i * 3)
          life[i] = 1
          sys.decay[i] = 0.6 + Math.random() * 0.8
          size[i] = ev.kind === 'snow' ? 1.2 + Math.random() * 2 : 2 + Math.random() * 3
        }
      }),
    [snow, sparkle],
  )

  const step = (sys: Sys, dt: number, gravity: number, drag: number) => {
    const pos = sys.geometry.attributes.position.array as Float32Array
    const life = sys.geometry.attributes.aLife.array as Float32Array
    const k = Math.exp(-drag * dt)
    for (let i = 0; i < MAX; i++) {
      if (life[i] <= 0) continue
      life[i] = Math.max(0, life[i] - dt * sys.decay[i])
      const i3 = i * 3
      sys.vel[i3] *= k
      sys.vel[i3 + 1] = sys.vel[i3 + 1] * k - gravity * dt
      sys.vel[i3 + 2] *= k
      pos[i3] += sys.vel[i3] * dt
      pos[i3 + 1] += sys.vel[i3 + 1] * dt
      pos[i3 + 2] += sys.vel[i3 + 2] * dt
    }
    const a = sys.geometry.attributes
    a.position.needsUpdate = a.aLife.needsUpdate = a.aColor.needsUpdate = a.aSize.needsUpdate = true
    sys.material.uniforms.uPixelRatio.value = dpr
  }

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    step(sparkle, dt, -0.4, 2.2) // lấp lánh hơi bay lên
    step(snow, dt, 6, 1.2)
  })

  return (
    <>
      <points geometry={sparkle.geometry} material={sparkle.material} frustumCulled={false} />
      <points geometry={snow.geometry} material={snow.material} frustumCulled={false} />
    </>
  )
}
