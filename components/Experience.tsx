'use client'
import dynamic from 'next/dynamic'
import { useEffect } from 'react'
import { audio } from '@/lib/audio'
import { useStore } from '@/lib/store'
import CursorSparkles from './ui/CursorSparkles'
import Intro from './ui/Intro'
import Overlay from './ui/Overlay'
import { useShortcuts } from './ui/useShortcuts'

// Three.js chỉ chạy phía client → tắt SSR cho Canvas
const Scene = dynamic(() => import('./scene/Scene'), { ssr: false })

export default function Experience() {
  const soundOn = useStore((s) => s.soundOn)
  const phase = useStore((s) => s.phase)
  useShortcuts()

  // Cá nhân hoá: ?to=Tên  →  "Gửi Tên"
  useEffect(() => {
    const to = new URLSearchParams(window.location.search).get('to')?.trim()
    if (to) useStore.getState().setRecipient(to.slice(0, 40))
  }, [])

  useEffect(() => {
    if (phase !== 'intro' && audio?.ready) audio.setEnabled(soundOn)
  }, [soundOn, phase])

  return (
    <>
      <div className="canvas-wrap">
        <Scene />
      </div>
      <CursorSparkles />
      <Overlay />
      <Intro />
    </>
  )
}
