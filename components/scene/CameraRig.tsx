'use client'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { CHAPTERS, SANTA_CHAPTER } from '@/lib/chapters'
import { santaWorld } from '@/lib/bus'
import { chapterTime, useStore } from '@/lib/store'

/** Điểm camera đang nhìn — chia sẻ để chuyển mượt sang OrbitControls */
export const rigTarget = new THREE.Vector3(...CHAPTERS[0].from.target)
const easeInOut = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2

/** Camera điện ảnh: dolly chậm theo từng chương + damping khi chuyển cảnh + rung tay nhẹ */
export function CameraRig() {
  const camera = useThree((s) => s.camera)
  const desiredPos = useMemo(() => new THREE.Vector3(), [])
  const desiredTarget = useMemo(() => new THREE.Vector3(), [])
  const a = useMemo(() => new THREE.Vector3(), [])
  const b = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    camera.position.set(...CHAPTERS[0].from.pos)
    camera.lookAt(rigTarget)
  }, [camera])

  useFrame(({ clock }, rawDt) => {
    const st = useStore.getState()
    if (st.phase === 'explore') return
    const time = clock.elapsedTime
    const ch = CHAPTERS[st.chapter]

    if (st.phase === 'intro') {
      // vòng lượn chậm trên bầu trời phía sau màn hình giới thiệu
      desiredPos.set(...ch.from.pos).add(a.set(Math.sin(time * 0.1) * 6, Math.sin(time * 0.13) * 2, 0))
      desiredTarget.set(...ch.from.target)
    } else {
      const t = easeInOut(THREE.MathUtils.clamp(chapterTime() / ch.duration, 0, 1))
      desiredPos.lerpVectors(a.set(...ch.from.pos), b.set(...ch.to.pos), t)
      desiredTarget.lerpVectors(a.set(...ch.from.target), b.set(...ch.to.target), t)
      if (st.chapter === SANTA_CHAPTER) desiredTarget.lerp(santaWorld, 0.55)
    }
    // rung tay máy quay
    desiredPos.x += Math.sin(time * 0.7) * 0.08 + Math.sin(time * 1.9) * 0.03
    desiredPos.y += Math.cos(time * 0.9) * 0.06

    // damping hàm mũ theo thời gian thực (ổn định với mọi FPS, máy yếu không bị trễ cảnh)
    const realDt = Math.min(rawDt, 1)
    camera.position.lerp(desiredPos, 1 - Math.exp(-realDt * 1.5))
    rigTarget.lerp(desiredTarget, 1 - Math.exp(-realDt * 2.2))
    camera.lookAt(rigTarget)
  })
  return null
}

/** Tự chuyển chương khi hết thời lượng */
export function Director() {
  useFrame(() => {
    const st = useStore.getState()
    if (st.phase !== 'story') return
    if (chapterTime() > CHAPTERS[st.chapter].duration) st.next()
  })
  return null
}

/** Chế độ tự khám phá: OrbitControls, tâm quay trượt mượt về cây thông */
export function ExploreControls() {
  const phase = useStore((s) => s.phase)
  const ref = useRef<OrbitControlsImpl>(null)
  const center = useMemo(() => new THREE.Vector3(0, 5, 0), [])
  useFrame((_, dt) => {
    if (ref.current) ref.current.target.lerp(center, 1 - Math.exp(-dt * 1.2))
  })
  if (phase !== 'explore') return null
  return (
    <OrbitControls
      ref={ref}
      makeDefault
      target={rigTarget.toArray()}
      enablePan={false}
      enableDamping
      dampingFactor={0.06}
      minDistance={5}
      maxDistance={60}
      maxPolarAngle={Math.PI * 0.49}
      autoRotate
      autoRotateSpeed={0.35}
    />
  )
}
