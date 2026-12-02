'use client'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { enhance } from '@/lib/materials'
import { chapterTime, useStore } from '@/lib/store'

// ------------------------------------------------------------- vật liệu -----
const cache = new Map<string, THREE.Material>()

export interface SoftOpts {
  rough?: number
  metal?: number
  /** vải nhung / lông: ánh sheen mềm ở rìa */
  sheen?: number
  sheenColor?: string
  clearcoat?: number
  emissive?: string
  emissiveIntensity?: number
  /** tuyết lấp lánh (người tuyết) */
  snowy?: boolean
}

/** Vật liệu vật lý mềm mại, dùng chung theo tham số (nhân vật dễ thương nhưng chân thực) */
export function soft(color: string, o: SoftOpts = {}) {
  const key = color + JSON.stringify(o)
  let m = cache.get(key)
  if (!m) {
    const mat = new THREE.MeshPhysicalMaterial({
      color,
      // độ nhám tối thiểu: tránh điểm phản chiếu vượt giới hạn half-float (Inf → NaN khi bloom)
      roughness: Math.max(o.rough ?? 0.6, 0.2),
      metalness: o.metal ?? 0,
      sheen: o.sheen ?? 0,
      sheenColor: new THREE.Color(o.sheenColor ?? '#ffffff'),
      sheenRoughness: 0.5,
      clearcoat: o.clearcoat ?? 0,
      clearcoatRoughness: 0.25,
    })
    if (o.emissive) {
      mat.emissive.set(o.emissive)
      mat.emissiveIntensity = o.emissiveIntensity ?? 1
      mat.toneMapped = false
    }
    m = o.snowy ? enhance(mat, { sparkle: 1.4 }) : mat
    cache.set(key, m)
  }
  return m
}

// ----------------------------------------------------------- bong bóng thoại --
export type Bubble = { text: string; id: number } | null

export function useBubble() {
  const [bubble, setBubble] = useState<Bubble>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const say = useCallback((text: string, ms = 2600) => {
    if (timer.current) clearTimeout(timer.current)
    setBubble({ text, id: Date.now() })
    timer.current = setTimeout(() => setBubble(null), ms)
  }, [])
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  return { bubble, say }
}

export function SpeechBubble({ bubble, y }: { bubble: Bubble; y: number }) {
  if (!bubble) return null
  return (
    <Html position={[0, y, 0]} center distanceFactor={9} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
      <div key={bubble.id} className="bubble">
        {bubble.text}
      </div>
    </Html>
  )
}

/** Emoji bay lên rồi mờ dần (tim, nốt nhạc, sao…) */
type Pop = { id: number; e: string; x: number }
export function useEmojiPops() {
  const [pops, setPops] = useState<Pop[]>([])
  const pop = useCallback((e: string, n = 3) => {
    const base = Date.now() + Math.random()
    const items = Array.from({ length: n }, (_, i) => ({ id: base + i, e, x: (Math.random() - 0.5) * 70 }))
    setPops((p) => [...p, ...items])
    setTimeout(() => setPops((p) => p.filter((it) => !items.includes(it))), 1700)
  }, [])
  return { pops, pop }
}

export function EmojiPops({ pops, y }: { pops: Pop[]; y: number }) {
  if (!pops.length) return null
  return (
    <Html position={[0, y, 0]} center distanceFactor={9} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
      <div className="emoji-pops">
        {pops.map((p, i) => (
          <span key={p.id} style={{ '--x': `${p.x}px`, animationDelay: `${(i % 4) * 0.08}s` } as React.CSSProperties}>
            {p.e}
          </span>
        ))}
      </div>
    </Html>
  )
}

// ------------------------------------------------------------- tiện ích ------
/** Gọi callback một lần khi chương `chapterIndex` chạy tới giây `at` */
export function useChapterCue(chapterIndex: number, at: number, cb: () => void) {
  const fired = useRef(-1)
  const cbRef = useRef(cb)
  useEffect(() => {
    cbRef.current = cb
  })
  useFrame(() => {
    const st = useStore.getState()
    if (st.phase !== 'story' || st.chapter !== chapterIndex) return
    if (fired.current !== st.chapterStartedAt && chapterTime() >= at) {
      fired.current = st.chapterStartedAt
      cbRef.current()
    }
  })
}

/** Cho phép tương tác (không phải intro, không phải thao tác kéo xoay) */
export function canInteract(delta: number) {
  return useStore.getState().phase !== 'intro' && delta <= 6
}

/** Con trỏ bàn tay khi rê vào vật thể tương tác */
export const hoverProps = {
  onPointerOver: (e: { stopPropagation: () => void }) => {
    e.stopPropagation()
    if (useStore.getState().phase !== 'intro') document.body.style.cursor = 'pointer'
  },
  onPointerOut: () => {
    document.body.style.cursor = ''
  },
}

/** Lò xo tắt dần cho hiệu ứng squash & stretch */
export function useSpring() {
  const v = useRef({ x: 0, vel: 0 })
  const kick = useCallback((amount = 1) => {
    v.current.vel += amount * 9
  }, [])
  const step = useCallback((dt: number) => {
    const s = v.current
    s.vel += (-170 * s.x - 9 * s.vel) * dt
    s.x += s.vel * dt
    return s.x
  }, [])
  return { kick, step }
}
