'use client'
import { RoundedBox, Sparkles } from '@react-three/drei'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { audio } from '@/lib/audio'
import { burstBus } from '@/lib/bus'
import { GIFTS_CHAPTER } from '@/lib/chapters'
import { wrappingTexture } from '@/lib/materials'
import { chapterTime, useStore } from '@/lib/store'
import { canInteract, hoverProps, soft, useSpring } from './cute/helpers'

type Pattern = Parameters<typeof wrappingTexture>[2]
interface GiftSpec {
  pos: THREE.Vector3Tuple
  size: THREE.Vector3Tuple
  paper: [string, string, Pattern]
  ribbon: string
}

const arc = (deg: number, r: number): THREE.Vector3Tuple => {
  const a = THREE.MathUtils.degToRad(deg)
  return [Math.cos(a) * r, 0, Math.sin(a) * r]
}

// Vòng cung phía trước cây (hướng +z, nơi camera nhìn vào)
export const GIFTS: GiftSpec[] = [
  { pos: arc(70, 3.7), size: [0.9, 0.75, 0.9], paper: ['#a8102a', '#f6d77e', 'dots'], ribbon: '#f3d27a' },
  { pos: arc(106, 3.9), size: [1.1, 0.6, 0.8], paper: ['#11452a', '#f2f2f2', 'snow'], ribbon: '#e9eef8' },
  { pos: arc(40, 3.8), size: [0.7, 1.0, 0.7], paper: ['#f4f1ea', '#c4162f', 'stripes'], ribbon: '#b3122e' },
  { pos: arc(140, 3.7), size: [0.85, 0.85, 0.85], paper: ['#173a8a', '#f6d77e', 'stars'], ribbon: '#f3d27a' },
  { pos: arc(88, 4.9), size: [0.6, 0.45, 0.6], paper: ['#d9ab4c', '#8a0f22', 'dots'], ribbon: '#8a0f22' },
  { pos: arc(12, 3.7), size: [1.0, 0.8, 0.9], paper: ['#5c1a52', '#ffd6f4', 'stars'], ribbon: '#f3d27a' },
  { pos: arc(168, 3.6), size: [0.8, 0.6, 1.1], paper: ['#f4f1ea', '#1d6b3a', 'trees'], ribbon: '#b3122e' },
]

const LID_H = 0.16
const RIB = 0.11

function Bow({ m }: { m: THREE.Material }) {
  return (
    <group position-y={LID_H / 2 + 0.05}>
      {[-1, 1].map((s) => (
        <group key={s} rotation-y={s > 0 ? 0 : Math.PI}>
          <mesh material={m} position={[0.13, 0.05, 0]} rotation={[Math.PI / 2, 0.35, 0]} scale={[1.35, 1, 0.55]} castShadow>
            <torusGeometry args={[0.1, 0.032, 12, 28]} />
          </mesh>
          {/* đuôi nơ */}
          <mesh material={m} position={[0.1, -0.02, 0.1]} rotation={[0.2, -0.6, -0.5]}>
            <boxGeometry args={[0.22, 0.012, 0.07]} />
          </mesh>
        </group>
      ))}
      <mesh material={m} scale={[1, 0.8, 1]}>
        <sphereGeometry args={[0.06, 16, 12]} />
      </mesh>
    </group>
  )
}

/** Ngôi sao bông nhỏ có mặt cười bay ra khi mở quà */
const starShape = (() => {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1 : 0.5
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  return s
})()

function CuteStar({ color }: { color: string }) {
  const geo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(starShape, { depth: 0.35, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.2, bevelSegments: 5 })
    g.center()
    return g
  }, [])
  return (
    <group>
      <mesh geometry={geo} material={soft('#ffd970', { emissive: color, emissiveIntensity: 1.6, rough: 0.35 })} />
      {[-0.28, 0.28].map((x) => (
        <mesh key={x} position={[x, 0.08, 0.42]} scale={[1, 1.3, 0.6]} material={soft('#1a1020', { clearcoat: 1, rough: 0.2 })}>
          <sphereGeometry args={[0.1, 12, 10]} />
        </mesh>
      ))}
      {[-0.45, 0.45].map((x) => (
        <mesh key={x} position={[x, -0.18, 0.4]} scale={[1.3, 0.8, 0.4]} material={soft('#ff8fa3', { rough: 0.5 })}>
          <sphereGeometry args={[0.09, 10, 8]} />
        </mesh>
      ))}
    </group>
  )
}

function Gift({ spec, index }: { spec: GiftSpec; index: number }) {
  const open = useStore((s) => s.giftsOpen[index])
  const [w, h, d] = spec.size
  const baseH = h - LID_H
  const root = useRef<THREE.Group>(null)
  const lid = useRef<THREE.Group>(null)
  const beam = useRef<THREE.Mesh>(null)
  const star = useRef<THREE.Group>(null)
  const p = useRef(0)
  const spring = useSpring()

  const mats = useMemo(() => {
    const tex = wrappingTexture(...spec.paper)
    tex.repeat.set(1.2, 1.2)
    return {
      paper: new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
      ribbon: new THREE.MeshPhysicalMaterial({
        color: spec.ribbon,
        roughness: 0.32,
        metalness: 0.15,
        sheen: 1,
        sheenColor: new THREE.Color(spec.ribbon).lerp(new THREE.Color('#ffffff'), 0.5),
        sheenRoughness: 0.25,
        clearcoat: 0.6,
        clearcoatRoughness: 0.3,
      }),
    }
  }, [spec])

  const beamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uOpacity: { value: 0 }, uColor: { value: new THREE.Color(spec.ribbon).multiplyScalar(2.2) } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv;
          void main(){ float a = pow(1.0 - vUv.y, 2.0) * uOpacity; gl_FragColor = vec4(uColor * a, a); }`,
        side: THREE.DoubleSide,
      }),
    [spec.ribbon],
  )

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    p.current = THREE.MathUtils.damp(p.current, open ? 1 : 0, open ? 3.2 : 5, dt)
    const k = p.current
    const t = clock.elapsedTime
    // squash & stretch kiểu hoạt hình
    const sq = spring.step(dt)
    root.current!.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5)
    lid.current!.position.set(k * 0.25, baseH + LID_H / 2 + k * (0.75 + Math.sin(t * 2 + index) * 0.05), 0)
    lid.current!.rotation.set(-k * 0.5, 0, k * 0.55)
    beamMat.uniforms.uOpacity.value = k * (0.55 + Math.sin(t * 3 + index) * 0.1)
    beam.current!.visible = k > 0.01
    star.current!.visible = k > 0.02
    star.current!.position.y = baseH + k * (1.3 + Math.sin(t * 2.4 + index) * 0.12)
    star.current!.rotation.set(0, Math.sin(t * 1.5 + index) * 0.6, Math.sin(t * 2 + index) * 0.15)
    star.current!.scale.setScalar(k * 0.2)
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!canInteract(e.delta)) return
    spring.kick(1)
    if (!open) {
      audio?.chime()
      const at = new THREE.Vector3(0, h + 0.3, 0)
      root.current!.localToWorld(at)
      burstBus.emit({ pos: at, kind: 'sparkle', color: spec.ribbon, count: 36, speed: 3 })
    } else audio?.pop()
    useStore.getState().openGift(index)
  }

  // mặt trước hộp quà hướng ra ngoài (về phía camera)
  const rot = Math.atan2(spec.pos[0], spec.pos[2]) + ((index % 3) - 1) * 0.2

  return (
    <group position={spec.pos} rotation-y={rot}>
      <group
        ref={root}
        onClick={onClick}
        onPointerEnter={() => spring.kick(0.35)}
        {...hoverProps}
      >
        <RoundedBox args={[w, baseH, d]} radius={0.025} smoothness={3} position-y={baseH / 2} material={mats.paper} castShadow receiveShadow />
        <mesh position-y={baseH / 2} material={mats.ribbon}>
          <boxGeometry args={[w + 0.012, baseH + 0.004, RIB]} />
        </mesh>
        <mesh position-y={baseH / 2} material={mats.ribbon}>
          <boxGeometry args={[RIB, baseH + 0.004, d + 0.012]} />
        </mesh>

        <group ref={lid}>
          <RoundedBox args={[w + 0.06, LID_H, d + 0.06]} radius={0.03} smoothness={3} material={mats.paper} castShadow />
          <mesh material={mats.ribbon}>
            <boxGeometry args={[w + 0.075, LID_H + 0.006, RIB]} />
          </mesh>
          <mesh material={mats.ribbon}>
            <boxGeometry args={[RIB, LID_H + 0.006, d + 0.075]} />
          </mesh>
          <Bow m={mats.ribbon} />
        </group>

        <mesh ref={beam} position-y={baseH + 0.9} material={beamMat}>
          <cylinderGeometry args={[Math.min(w, d) * 0.45, Math.min(w, d) * 0.38, 1.8, 24, 1, true]} />
        </mesh>
        <group ref={star}>
          <CuteStar color={spec.ribbon} />
        </group>
        {open && <Sparkles count={24} scale={[w, 1.6, d]} position-y={baseH + 0.8} size={4} speed={0.8} color={spec.ribbon} />}
      </group>
    </group>
  )
}

/** Tự mở quà lần lượt trong chương "Gifts of Love" */
function GiftDirector() {
  useFrame(() => {
    const st = useStore.getState()
    if (st.phase !== 'story' || st.chapter !== GIFTS_CHAPTER) return
    const t = chapterTime()
    GIFTS.forEach((_, i) => {
      if (!st.giftsOpen[i] && t > 1.2 + i * 0.45) {
        st.openGift(i, true)
        audio?.chime()
      }
    })
  })
  return null
}

export default function Gifts() {
  return (
    <group>
      {GIFTS.map((g, i) => (
        <Gift key={i} spec={g} index={i} />
      ))}
      <GiftDirector />
    </group>
  )
}
