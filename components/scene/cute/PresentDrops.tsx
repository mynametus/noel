'use client'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { audio } from '@/lib/audio'
import { burstBus, presentDropBus } from '@/lib/bus'
import { terrainHeight } from '@/lib/terrain'
import { canInteract, hoverProps, soft } from './helpers'

const COLORS: [string, string][] = [
  ['#c8102e', '#f3d27a'],
  ['#1d6b3a', '#f4efe6'],
  ['#2a4fb0', '#f3d27a'],
  ['#d9ab4c', '#8a0f22'],
  ['#7a2a8a', '#ffd6f4'],
]

interface Drop {
  id: number
  start: THREE.Vector3
  drift: THREE.Vector2
  colors: [string, string]
}

/** Một hộp quà nhỏ đáp dù xuống từ xe ông già Noel */
function ParachuteGift({ drop, onDone }: { drop: Drop; onDone: (id: number) => void }) {
  const g = useRef<THREE.Group>(null)
  const chute = useRef<THREE.Group>(null)
  const box = useRef<THREE.Group>(null)
  const s = useRef({ landed: false, t: 0, landT: 0, vy: 0, pos: drop.start.clone(), bounce: 0 })
  const canopy = useMemo(() => {
    // dù sọc xen kẽ hai màu
    const geo = new THREE.SphereGeometry(0.55, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    const col = new Float32Array(geo.attributes.position.count * 3)
    const a = new THREE.Color(drop.colors[0])
    const b = new THREE.Color('#ffffff')
    for (let i = 0; i < geo.attributes.position.count; i++) {
      const x = geo.attributes.position.getX(i)
      const z = geo.attributes.position.getZ(i)
      const seg = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8)
      ;(seg % 2 ? a : b).toArray(col, i * 3)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    return geo
  }, [drop.colors])
  const canopyMat = useMemo(() => new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6, sheen: 1, transparent: true }), [])

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const st = s.current
    st.t += dt
    const ground = terrainHeight(st.pos.x, st.pos.z)
    if (!st.landed) {
      // rơi tự do một chút rồi bung dù, rơi chậm và đung đưa
      const open = Math.min(1, st.t / 0.8)
      const terminal = THREE.MathUtils.lerp(14, 2.6, open)
      st.vy = Math.max(st.vy - 9.8 * dt, -terminal)
      st.pos.y += st.vy * dt
      st.pos.x += drop.drift.x * dt
      st.pos.z += drop.drift.y * dt
      chute.current!.scale.setScalar(Math.max(0.05, open))
      g.current!.rotation.z = Math.sin(clock.elapsedTime * 1.8 + drop.id) * 0.18 * open
      g.current!.rotation.x = Math.cos(clock.elapsedTime * 1.4 + drop.id) * 0.12 * open
      if (st.pos.y <= ground + 0.2) {
        st.landed = true
        st.landT = st.t
        st.pos.y = ground + 0.2
        st.bounce = 1
        burstBus.emit({ pos: st.pos.clone(), kind: 'snow', count: 25, speed: 2 })
        burstBus.emit({ pos: st.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), kind: 'sparkle', color: drop.colors[1], count: 20, speed: 2 })
        audio?.pop()
      }
    } else {
      const since = st.t - st.landT
      g.current!.rotation.x = THREE.MathUtils.damp(g.current!.rotation.x, 0, 6, dt)
      g.current!.rotation.z = THREE.MathUtils.damp(g.current!.rotation.z, 0, 6, dt)
      // dù xẹp xuống và biến mất
      chute.current!.scale.setScalar(Math.max(0.001, 1 - since * 1.5))
      canopyMat.opacity = Math.max(0, 1 - since * 1.5)
      st.bounce = THREE.MathUtils.damp(st.bounce, 0, 3, dt)
      const k = Math.sin(since * 18) * st.bounce * 0.25
      box.current!.scale.set(1 + k, 1 - k, 1 + k)
      // nằm lại 14 giây rồi thu nhỏ biến mất
      if (since > 14) {
        const out = Math.max(0, 1 - (since - 14) * 2)
        g.current!.scale.setScalar(out)
        if (out <= 0) onDone(drop.id)
      }
    }
    g.current!.position.copy(st.pos)
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!canInteract(e.delta)) return
    s.current.bounce = 1
    audio?.chime()
    burstBus.emit({ pos: s.current.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), kind: 'sparkle', color: drop.colors[1], count: 30, speed: 3 })
  }

  return (
    <group ref={g}>
      <group ref={box} onClick={onClick} {...hoverProps}>
        <mesh material={soft(drop.colors[0], { rough: 0.45, clearcoat: 0.4 })} castShadow>
          <boxGeometry args={[0.4, 0.4, 0.4]} />
        </mesh>
        <mesh material={soft(drop.colors[1], { rough: 0.3, sheen: 1 })}>
          <boxGeometry args={[0.42, 0.41, 0.08]} />
        </mesh>
        <mesh material={soft(drop.colors[1], { rough: 0.3, sheen: 1 })}>
          <boxGeometry args={[0.08, 0.41, 0.42]} />
        </mesh>
        <mesh material={soft(drop.colors[1], { rough: 0.3, sheen: 1 })} position-y={0.24} scale={[1.6, 0.7, 0.8]}>
          <sphereGeometry args={[0.06, 10, 8]} />
        </mesh>
      </group>
      <group ref={chute} position-y={0.25}>
        <mesh geometry={canopy} material={canopyMat} position-y={0.95} />
        {[0, 1, 2, 3].map((i) => {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4
          const top = new THREE.Vector3(Math.cos(a) * 0.52, 0.95, Math.sin(a) * 0.52)
          const mid = top.clone().multiplyScalar(0.5)
          const len = top.length()
          return (
            <mesh key={i} position={mid} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().normalize())}>
              <cylinderGeometry args={[0.006, 0.006, len, 4]} />
              <meshBasicMaterial color="#ddd" />
            </mesh>
          )
        })}
      </group>
    </group>
  )
}

/** Quản lý các hộp quà ông già Noel thả xuống */
export default function PresentDrops() {
  const [drops, setDrops] = useState<Drop[]>([])
  const id = useRef(0)

  useEffect(
    () =>
      presentDropBus.subscribe((at) => {
        const batch: Drop[] = Array.from({ length: 4 }, (_, k) => {
          // rơi về phía khu làng (gần tâm) để người xem thấy được
          const toCenter = new THREE.Vector2(-at.x, -at.z).normalize().multiplyScalar(1.2 + Math.random() * 1.5)
          return {
            id: ++id.current,
            start: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, -1 - k * 0.6, (Math.random() - 0.5) * 3)),
            drift: toCenter.add(new THREE.Vector2((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8)),
            colors: COLORS[Math.floor(Math.random() * COLORS.length)],
          }
        })
        setDrops((d) => [...d, ...batch].slice(-16))
      }),
    [],
  )

  return (
    <>
      {drops.map((d) => (
        <ParachuteGift key={d.id} drop={d} onDone={(x) => setDrops((ds) => ds.filter((it) => it.id !== x))} />
      ))}
    </>
  )
}
