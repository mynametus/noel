'use client'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { audio } from '@/lib/audio'
import { burstBus, snowballHitBus, throwBus } from '@/lib/bus'
import { soft } from './helpers'

const POOL = 10

interface Ball {
  active: boolean
  t: number
  dur: number
  from: THREE.Vector3
  to: THREE.Vector3
  arc: number
}
interface Splat {
  life: number
}

/** Ném bóng tuyết: chạm mặt đất → bóng bay theo đường parabol từ phía camera, vỡ tung khi chạm */
export default function Snowballs() {
  const camera = useThree((s) => s.camera)
  const balls = useRef<Ball[]>(Array.from({ length: POOL }, () => ({ active: false, t: 0, dur: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), arc: 1 })))
  const splats = useRef<Splat[]>(Array.from({ length: POOL }, () => ({ life: 0 })))
  const ballMeshes = useRef<(THREE.Mesh | null)[]>([])
  const splatMeshes = useRef<(THREE.Mesh | null)[]>([])
  const next = useRef(0)
  const splatMats = useMemo(
    () => Array.from({ length: POOL }, () => new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.9, transparent: true, depthWrite: false })),
    [],
  )
  const ballMat = soft('#f6f9ff', { rough: 0.85, sheen: 0.5, sheenColor: '#cfe0ff', snowy: true })

  useEffect(
    () =>
      throwBus.subscribe((target) => {
        const i = next.current
        next.current = (next.current + 1) % POOL
        const b = balls.current[i]
        // xuất phát từ dưới-phải tầm nhìn, như tay người chơi
        const from = new THREE.Vector3(0.35, -0.45, -0.6).applyQuaternion(camera.quaternion).add(camera.position)
        const dist = from.distanceTo(target)
        b.active = true
        b.t = 0
        b.dur = THREE.MathUtils.clamp(dist / 20, 0.35, 1.1)
        b.from.copy(from)
        b.to.copy(target).add(new THREE.Vector3(0, 0.08, 0))
        b.arc = dist * 0.14
        audio?.whoosh()
      }),
    [camera],
  )

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    balls.current.forEach((b, i) => {
      const m = ballMeshes.current[i]
      if (!m) return
      m.visible = b.active
      if (!b.active) return
      b.t += dt / b.dur
      const u = Math.min(b.t, 1)
      m.position.lerpVectors(b.from, b.to, u)
      m.position.y += Math.sin(u * Math.PI) * b.arc
      m.rotation.x += dt * 12
      if (b.t >= 1) {
        b.active = false
        burstBus.emit({ pos: b.to.clone(), kind: 'snow', count: 55, speed: 3.2 })
        snowballHitBus.emit(b.to.clone())
        audio?.splat()
        // vết tuyết loang trên mặt đất
        const s = splats.current[i]
        s.life = 1
        const sm = splatMeshes.current[i]!
        sm.position.copy(b.to).setY(b.to.y - 0.05)
        sm.rotation.z = Math.random() * Math.PI
      }
    })
    splats.current.forEach((s, i) => {
      const sm = splatMeshes.current[i]
      if (!sm) return
      s.life = Math.max(0, s.life - dt * 0.12)
      sm.visible = s.life > 0
      splatMats[i].opacity = Math.min(1, s.life * 3) * 0.9
      sm.scale.setScalar(0.5 + (1 - s.life) * 0.15)
    })
  })

  return (
    <>
      {balls.current.map((_, i) => (
        <mesh
          key={`b${i}`}
          material={ballMat}
          visible={false}
          castShadow
          ref={(m) => {
            ballMeshes.current[i] = m
          }}
        >
          <icosahedronGeometry args={[0.13, 2]} />
        </mesh>
      ))}
      {splatMats.map((mat, i) => (
        <mesh
          key={`s${i}`}
          material={mat}
          rotation-x={-Math.PI / 2}
          visible={false}
          ref={(m) => {
            splatMeshes.current[i] = m
          }}
        >
          <circleGeometry args={[0.5, 9]} />
        </mesh>
      ))}
    </>
  )
}
