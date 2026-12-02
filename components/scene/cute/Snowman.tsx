'use client'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { audio } from '@/lib/audio'
import { burstBus, snowballHitBus } from '@/lib/bus'
import { FRIENDS_CHAPTER, LAYOUT } from '@/lib/chapters'
import { rng } from '@/lib/terrain'
import { canInteract, EmojiPops, hoverProps, soft, SpeechBubble, useBubble, useChapterCue, useEmojiPops, useSpring } from './helpers'

const PHRASES = [
  'Giáng Sinh vui vẻ! ☃️',
  'Ôm một cái nào! 🤗',
  'Mũi tớ là cà rốt đấy 🥕',
  'Lạnh quá… mà vui ghê!',
  'Chúc bạn thật nhiều quà 🎁',
  'Tớ thích tuyết rơi lắm ❄️',
  'Hô hô… à nhầm, đó là ông Noel 🎅',
]
const OUCH = ['Ui da! 😵', 'Ném trúng rồi! 😆', 'Lạnh cả mũi! 🥶', 'Chơi lại nè! ❄️']

/** Khối cầu tuyết hơi gồ ghề như nặn bằng tay */
function lumpySphere(r: number, seed: number) {
  const g = new THREE.SphereGeometry(r, 48, 32)
  const pos = g.attributes.position as THREE.BufferAttribute
  const rand = rng(seed)
  const k = [rand() * 10, rand() * 10, rand() * 10]
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const n = Math.sin(v.x * 7 + k[0]) * Math.sin(v.y * 6 + k[1]) * Math.sin(v.z * 8 + k[2])
    v.multiplyScalar(1 + n * 0.035 + (rand() - 0.5) * 0.008)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

function carrotGeometry() {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    pts.push(new THREE.Vector2(0.075 * (1 - t) * (1 + 0.08 * Math.sin(t * 40)), t * 0.42))
  }
  const g = new THREE.LatheGeometry(pts, 16)
  g.rotateX(Math.PI / 2)
  return g
}

function Arm({ side, armRef }: { side: 1 | -1; armRef?: React.RefObject<THREE.Group | null> }) {
  const wood = soft('#4a2f1e', { rough: 0.95 })
  return (
    <group ref={armRef} position={[side * 0.5, 1.95, 0]} rotation-z={side * -0.5}>
      <mesh material={wood} position-x={side * 0.42} rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.022, 0.038, 0.85, 7]} />
      </mesh>
      {/* nhánh nhỏ như ngón tay */}
      {[0.55, 0.75].map((d, i) => (
        <mesh key={d} material={wood} position={[side * (d + 0.08), 0.07, 0]} rotation-z={side * (i ? -0.7 : 0.8) + Math.PI / 2}>
          <cylinderGeometry args={[0.012, 0.02, 0.22, 6]} />
        </mesh>
      ))}
    </group>
  )
}

export default function Snowman() {
  const root = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const eyes = useRef<THREE.Group>(null)
  const waveArm = useRef<THREE.Group>(null)
  const { bubble, say } = useBubble()
  const { pops, pop } = useEmojiPops()
  const spring = useSpring()
  const state = useRef({ jump: -1, spin: 0, wave: 0, shake: 0, blinkAt: 2, blink: 0 })

  const geo = useMemo(() => ({ bottom: lumpySphere(0.8, 1), middle: lumpySphere(0.58, 2), head: lumpySphere(0.42, 3), carrot: carrotGeometry() }), [])
  const snow = soft('#f4f7ff', { rough: 0.85, sheen: 0.4, sheenColor: '#cfe0ff', snowy: true })
  const coal = soft('#141016', { rough: 0.35, clearcoat: 1 })
  const shine = soft('#ffffff', { emissive: '#ffffff', emissiveIntensity: 2 })

  const jump = (msg?: string) => {
    state.current.jump = 0
    state.current.spin = 0
    spring.kick(-0.6)
    audio?.boing()
    say(msg ?? PHRASES[Math.floor(Math.random() * PHRASES.length)])
    pop(Math.random() > 0.5 ? '❄️' : '💙', 4)
  }
  const wave = (msg?: string) => {
    state.current.wave = 2.4
    if (msg) say(msg)
  }

  useChapterCue(FRIENDS_CHAPTER, 0.8, () => wave('Xin chào! ☃️'))
  useChapterCue(FRIENDS_CHAPTER, 4.6, () => jump('Giáng Sinh vui vẻ! 🎄'))

  // Bị ném trúng bóng tuyết
  useEffect(
    () =>
      snowballHitBus.subscribe((p) => {
        if (!root.current) return
        const me = root.current.getWorldPosition(new THREE.Vector3())
        if (Math.hypot(p.x - me.x, p.z - me.z) < 1.4 && p.y < 3.2) {
          state.current.shake = 1
          spring.kick(0.8)
          say(OUCH[Math.floor(Math.random() * OUCH.length)], 2000)
          pop('⭐', 3)
        }
      }),
    [say, pop, spring],
  )

  useFrame(({ clock, camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    const s = state.current

    // nhảy + xoay một vòng
    let y = 0
    if (s.jump >= 0) {
      s.jump += dt / 0.75
      y = Math.sin(Math.min(s.jump, 1) * Math.PI) * 0.9
      s.spin = Math.min(s.jump, 1) * Math.PI * 2
      if (s.jump >= 1) {
        s.jump = -1
        s.spin = 0
        spring.kick(1.1) // tiếp đất: bẹp xuống
        burstBus.emit({ pos: root.current!.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.1, 0)), kind: 'snow', count: 40, speed: 2.5 })
      }
    }
    const sq = spring.step(dt)
    body.current!.position.y = y
    body.current!.rotation.y = s.spin
    body.current!.scale.set(1 + sq * 0.4 + Math.sin(t * 2) * 0.008, 1 - sq + Math.sin(t * 2) * 0.012, 1 + sq * 0.4)

    // lắc đầu khi bị ném + nghiêng đầu nhìn camera
    s.shake = THREE.MathUtils.damp(s.shake, 0, 3, dt)
    const local = root.current!.worldToLocal(camera.position.clone())
    const look = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -0.7, 0.7)
    head.current!.rotation.y = THREE.MathUtils.damp(head.current!.rotation.y, look, 3, dt) + Math.sin(t * 30) * 0.15 * s.shake
    head.current!.rotation.z = Math.sin(t * 0.9) * 0.06

    // chớp mắt
    if (t > s.blinkAt) {
      s.blink = 1
      s.blinkAt = t + 2.5 + Math.random() * 3
    }
    s.blink = Math.max(0, s.blink - dt * 7)
    eyes.current!.scale.y = 1 - Math.sin(s.blink * Math.PI) * 0.9

    // vẫy tay
    s.wave = Math.max(0, s.wave - dt)
    const w = s.wave > 0 ? 0.8 + Math.sin(t * 12) * 0.45 : -0.4 + Math.sin(t * 1.3) * 0.05
    waveArm.current!.rotation.z = THREE.MathUtils.damp(waveArm.current!.rotation.z, w, 8, dt)
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!canInteract(e.delta)) return
    if (state.current.jump >= 0) return
    if (Math.random() > 0.35) jump()
    else {
      wave(PHRASES[Math.floor(Math.random() * PHRASES.length)])
      pop('👋', 1)
      audio?.squeak()
    }
  }

  return (
    <group ref={root} position={LAYOUT.snowman} rotation-y={0.35}>
      {/* bóng mềm dưới chân */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.02}>
        <circleGeometry args={[0.95, 32]} />
        <meshBasicMaterial color="#000" transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <group ref={body} onClick={onClick} {...hoverProps}>
        <mesh geometry={geo.bottom} material={snow} position-y={0.7} castShadow receiveShadow />
        <mesh geometry={geo.middle} material={snow} position-y={1.75} castShadow receiveShadow />
        {[1.95, 1.75, 1.55].map((y, i) => (
          <mesh key={y} material={coal} position={[0, y, 0.55 - Math.abs(i - 1) * 0.04]}>
            <dodecahedronGeometry args={[0.055, 0]} />
          </mesh>
        ))}

        {/* khăn len đỏ */}
        <group position-y={2.2}>
          <mesh material={soft('#c8102e', { rough: 0.9, sheen: 1, sheenColor: '#ff8a9a' })} rotation-x={Math.PI / 2} castShadow>
            <torusGeometry args={[0.36, 0.1, 14, 32]} />
          </mesh>
          <mesh material={soft('#f4efe6', { rough: 0.9, sheen: 1 })} rotation-x={Math.PI / 2} position-y={0.02}>
            <torusGeometry args={[0.37, 0.035, 8, 32]} />
          </mesh>
          <mesh material={soft('#c8102e', { rough: 0.9, sheen: 1, sheenColor: '#ff8a9a' })} position={[0.22, -0.3, 0.3]} rotation={[0.2, 0, 0.25]} castShadow>
            <boxGeometry args={[0.18, 0.55, 0.06]} />
          </mesh>
        </group>

        <group ref={head} position-y={2.55}>
          <mesh geometry={geo.head} material={snow} castShadow />
          {/* mắt to tròn có điểm sáng */}
          <group ref={eyes} position={[0, 0.08, 0.36]}>
            {[-0.14, 0.14].map((x) => (
              <group key={x} position-x={x}>
                <mesh material={coal} scale={[1, 1.15, 0.7]}>
                  <sphereGeometry args={[0.06, 16, 12]} />
                </mesh>
                <mesh material={shine} position={[0.02, 0.03, 0.04]}>
                  <sphereGeometry args={[0.016, 8, 6]} />
                </mesh>
              </group>
            ))}
          </group>
          {/* má hồng */}
          {[-0.24, 0.24].map((x) => (
            <mesh key={x} position={[x, -0.06, 0.32]} scale={[1.3, 0.7, 0.4]} material={soft('#ff9aa8', { rough: 0.9 })}>
              <sphereGeometry args={[0.06, 12, 8]} />
            </mesh>
          ))}
          {/* mũi cà rốt */}
          <mesh geometry={geo.carrot} material={soft('#ff7a1a', { rough: 0.6 })} position={[0, -0.02, 0.38]} castShadow />
          {/* miệng cười bằng sỏi than */}
          {Array.from({ length: 5 }, (_, i) => {
            const a = ((i - 2) / 2) * 0.7
            return (
              <mesh key={i} material={coal} position={[Math.sin(a) * 0.17, -0.17 + (1 - Math.cos(a)) * 0.12, 0.36]}>
                <sphereGeometry args={[0.024, 8, 6]} />
              </mesh>
            )
          })}
          {/* mũ dạ chóp cao + nhành nhựa ruồi */}
          <group position={[0, 0.34, 0]} rotation-z={-0.12}>
            <mesh material={soft('#1b1b22', { rough: 0.8, sheen: 0.7, sheenColor: '#5a6078' })} castShadow>
              <cylinderGeometry args={[0.42, 0.42, 0.04, 32]} />
            </mesh>
            <mesh material={soft('#1b1b22', { rough: 0.8, sheen: 0.7, sheenColor: '#5a6078' })} position-y={0.24} castShadow>
              <cylinderGeometry args={[0.26, 0.28, 0.46, 32]} />
            </mesh>
            <mesh material={soft('#a30f25', { rough: 0.5, sheen: 1 })} position-y={0.08}>
              <cylinderGeometry args={[0.285, 0.285, 0.08, 32]} />
            </mesh>
            {[-0.5, 0.4].map((r) => (
              <mesh key={r} material={soft('#1e5a2c', { rough: 0.4, clearcoat: 0.8 })} position={[0.16, 0.12, 0.2]} rotation={[0.2, 0, r]} scale={[1, 0.45, 0.15]}>
                <sphereGeometry args={[0.08, 10, 8]} />
              </mesh>
            ))}
            {[0, 1, 2].map((i) => (
              <mesh key={i} material={soft('#e0102a', { rough: 0.2, clearcoat: 1 })} position={[0.16 + (i - 1) * 0.035, 0.1 + (i % 2) * 0.03, 0.24]}>
                <sphereGeometry args={[0.025, 10, 8]} />
              </mesh>
            ))}
          </group>
        </group>

        <Arm side={1} armRef={waveArm} />
        <Arm side={-1} />
      </group>

      <SpeechBubble bubble={bubble} y={3.6} />
      <EmojiPops pops={pops} y={3.2} />
    </group>
  )
}
