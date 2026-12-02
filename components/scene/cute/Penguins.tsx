'use client'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { audio } from '@/lib/audio'
import { burstBus, snowballHitBus } from '@/lib/bus'
import { FRIENDS_CHAPTER, LAYOUT } from '@/lib/chapters'
import { terrainHeight } from '@/lib/terrain'
import { canInteract, EmojiPops, hoverProps, soft, SpeechBubble, useBubble, useChapterCue, useEmojiPops, useSpring } from './helpers'

const CHIRPS = ['Píp píp! 🐧', 'Noel vui vẻ! 💖', 'Tớ biết trượt tuyết đó!', 'Lạch bạch lạch bạch~', 'Cá ơi đâu rồi? 🐟']

/** Thân chim cánh cụt hình quả trứng (lathe) */
function bodyGeometry() {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 24; i++) {
    const t = i / 24
    const y = t * 0.95
    // hông rộng, eo thon lên đầu tròn
    const r = Math.sin(Math.PI * Math.pow(t, 0.85)) * (0.34 - t * 0.1) + (t < 0.05 ? 0.02 : 0)
    pts.push(new THREE.Vector2(Math.max(r, 0.001), y))
  }
  return new THREE.LatheGeometry(pts, 40)
}

interface PenguinProps {
  scale: number
  phase: number
  radius: number
  speed: number
  hat: boolean
  scarf?: string
}

function Penguin({ scale, phase, radius, speed, hat, scarf }: PenguinProps) {
  const root = useRef<THREE.Group>(null)
  const body = useRef<THREE.Group>(null)
  const flippers = useRef<(THREE.Group | null)[]>([])
  const feet = useRef<(THREE.Mesh | null)[]>([])
  const eyes = useRef<THREE.Group>(null)
  const { bubble, say } = useBubble()
  const { pops, pop } = useEmojiPops()
  const spring = useSpring()
  const st = useRef({ hop: -1, flap: 0, blinkAt: 1 + phase, blink: 0, angle: phase })
  const geo = useMemo(bodyGeometry, [])

  const feather = soft('#16171d', { rough: 0.45, sheen: 0.8, sheenColor: '#6574a8', clearcoat: 0.35 })
  const belly = soft('#f6f4ee', { rough: 0.7, sheen: 0.6 })
  const orange = soft('#ff9a1f', { rough: 0.45, clearcoat: 0.5 })
  const eyeWhite = soft('#ffffff', { rough: 0.2, clearcoat: 1 })
  const pupil = soft('#0d0b10', { rough: 0.15, clearcoat: 1 })
  const shine = soft('#ffffff', { emissive: '#ffffff', emissiveIntensity: 2 })

  const hop = (msg?: string, emoji = '💖') => {
    if (st.current.hop >= 0) return
    st.current.hop = 0
    st.current.flap = 1.2
    spring.kick(-0.5)
    audio?.squeak()
    if (msg) say(msg, 2000)
    pop(emoji, 3)
  }

  useChapterCue(FRIENDS_CHAPTER, 3 + phase * 0.12, () => hop(phase < 1 ? 'Píp! Chào bạn! 🐧' : undefined))
  useChapterCue(FRIENDS_CHAPTER, 6.2 + phase * 0.1, () => hop(undefined, '🎶'))

  useEffect(
    () =>
      snowballHitBus.subscribe((p) => {
        if (!root.current) return
        const me = root.current.getWorldPosition(new THREE.Vector3())
        if (p.distanceTo(me) < 1.3) hop('Á! Lạnh quá 😲', '💦')
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  )

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const t = clock.elapsedTime
    const s = st.current
    const hopping = s.hop >= 0

    // đi dạo vòng quanh, dừng lại khi đang nhảy
    if (!hopping) s.angle += (speed / radius) * dt
    const cx = LAYOUT.penguins[0] + Math.cos(s.angle) * radius
    const cz = LAYOUT.penguins[2] + Math.sin(s.angle) * radius
    const g = root.current!
    g.position.set(cx, terrainHeight(cx, cz), cz)
    g.rotation.y = -s.angle // hướng theo tiếp tuyến vòng đi

    let y = 0
    if (hopping) {
      s.hop += dt / 0.55
      y = Math.sin(Math.min(s.hop, 1) * Math.PI) * 0.45
      if (s.hop >= 1) {
        s.hop = -1
        spring.kick(0.9)
        burstBus.emit({ pos: g.position.clone().add(new THREE.Vector3(0, 0.05, 0)), kind: 'snow', count: 14, speed: 1.6 })
      }
    }
    const sq = spring.step(dt)
    const step = t * 9 + phase * 3
    const b = body.current!
    b.position.y = y + Math.abs(Math.sin(step)) * 0.035 * (hopping ? 0 : 1)
    b.rotation.z = hopping ? 0 : Math.sin(step) * 0.14 // dáng đi lạch bạch
    b.scale.set(1 + sq * 0.45, 1 - sq, 1 + sq * 0.45)

    s.flap = Math.max(0, s.flap - dt)
    const flap = s.flap > 0 ? Math.sin(t * 30) * 0.7 + 0.5 : Math.sin(step) * 0.12 + 0.12
    flippers.current.forEach((f, i) => {
      if (f) f.rotation.z = (i ? -1 : 1) * flap
    })
    feet.current.forEach((f, i) => {
      if (f) f.rotation.x = hopping ? 0.3 : Math.sin(step + i * Math.PI) * 0.35
    })

    if (t > s.blinkAt) {
      s.blink = 1
      s.blinkAt = t + 2 + Math.random() * 3.5
    }
    s.blink = Math.max(0, s.blink - dt * 8)
    eyes.current!.scale.y = 1 - Math.sin(s.blink * Math.PI) * 0.9
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!canInteract(e.delta)) return
    hop(CHIRPS[Math.floor(Math.random() * CHIRPS.length)])
  }

  return (
    <group ref={root}>
      <group scale={scale}>
        <mesh rotation-x={-Math.PI / 2} position-y={0.015}>
          <circleGeometry args={[0.32, 24]} />
          <meshBasicMaterial color="#000" transparent opacity={0.2} depthWrite={false} />
        </mesh>
        {/* mặt nhìn theo +z cục bộ = hướng đi (root xoay theo tiếp tuyến) */}
        <group>
          <group ref={body} onClick={onClick} {...hoverProps}>
            <mesh geometry={geo} material={feather} position-y={0.06} castShadow />
            <mesh material={belly} position={[0, 0.4, 0.13]} scale={[0.24, 0.33, 0.2]}>
              <sphereGeometry args={[1, 28, 20]} />
            </mesh>
            {/* mặt trắng hình trái tim */}
            {[-0.06, 0.06].map((x) => (
              <mesh key={x} material={belly} position={[x, 0.82, 0.13]} scale={[0.09, 0.1, 0.07]}>
                <sphereGeometry args={[1, 16, 12]} />
              </mesh>
            ))}
            <group ref={eyes} position={[0, 0.84, 0.19]}>
              {[-0.055, 0.055].map((x) => (
                <group key={x} position-x={x}>
                  <mesh material={eyeWhite} scale={[1, 1.15, 0.6]}>
                    <sphereGeometry args={[0.04, 14, 10]} />
                  </mesh>
                  <mesh material={pupil} position-z={0.02} scale={[1, 1.2, 0.6]}>
                    <sphereGeometry args={[0.026, 12, 10]} />
                  </mesh>
                  <mesh material={shine} position={[0.01, 0.015, 0.035]}>
                    <sphereGeometry args={[0.008, 6, 6]} />
                  </mesh>
                </group>
              ))}
            </group>
            {/* má hồng + mỏ */}
            {[-0.1, 0.1].map((x) => (
              <mesh key={x} position={[x, 0.77, 0.16]} scale={[1.3, 0.7, 0.4]} material={soft('#ff9aa8', { rough: 0.9 })}>
                <sphereGeometry args={[0.025, 10, 8]} />
              </mesh>
            ))}
            <mesh material={orange} position={[0, 0.78, 0.24]} rotation-x={Math.PI / 2} scale={[1.2, 1, 0.7]}>
              <coneGeometry args={[0.035, 0.09, 12]} />
            </mesh>
            {/* cánh */}
            {[-1, 1].map((sd, i) => (
              <group
                key={sd}
                position={[sd * 0.27, 0.6, 0]}
                ref={(g) => {
                  flippers.current[i] = g
                }}
              >
                <mesh material={feather} position={[sd * 0.04, -0.15, 0]} rotation-z={sd * 0.25} scale={[0.05, 0.22, 0.11]}>
                  <sphereGeometry args={[1, 14, 10]} />
                </mesh>
              </group>
            ))}
            {/* chân */}
            {[-0.1, 0.1].map((x, i) => (
              <mesh
                key={x}
                material={orange}
                position={[x, 0.03, 0.08]}
                scale={[0.08, 0.025, 0.12]}
                ref={(m) => {
                  feet.current[i] = m
                }}
              >
                <sphereGeometry args={[1, 12, 8]} />
              </mesh>
            ))}
            {/* mũ Noel nhung đỏ */}
            {hat && (
              <group position={[0, 0.96, -0.02]} rotation={[-0.25, 0, 0.18]}>
                <mesh material={soft('#b3121f', { rough: 0.7, sheen: 1, sheenColor: '#ff7d8b' })} position-y={0.11} rotation-z={-0.2}>
                  <coneGeometry args={[0.15, 0.3, 24]} />
                </mesh>
                <mesh material={soft('#f7f7f7', { rough: 0.95, sheen: 1 })} rotation-x={Math.PI / 2}>
                  <torusGeometry args={[0.15, 0.04, 10, 28]} />
                </mesh>
                <mesh material={soft('#f7f7f7', { rough: 0.95, sheen: 1 })} position={[0.06, 0.25, 0]}>
                  <sphereGeometry args={[0.045, 12, 10]} />
                </mesh>
              </group>
            )}
            {scarf && (
              <mesh material={soft(scarf, { rough: 0.9, sheen: 1 })} position-y={0.66} rotation-x={Math.PI / 2}>
                <torusGeometry args={[0.24, 0.05, 10, 28]} />
              </mesh>
            )}
          </group>
        </group>
      </group>
      <SpeechBubble bubble={bubble} y={1.45 * scale} />
      <EmojiPops pops={pops} y={1.2 * scale} />
    </group>
  )
}

export default function Penguins() {
  return (
    <group>
      <Penguin scale={1.25} phase={0} radius={1.7} speed={0.55} hat />
      <Penguin scale={1.1} phase={2.2} radius={1.7} speed={0.55} hat={false} scarf="#2b7a4b" />
      <Penguin scale={0.75} phase={2.75} radius={1.7} speed={0.55} hat />
    </group>
  )
}
