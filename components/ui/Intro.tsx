'use client'
import { useProgress } from '@react-three/drei'
import { useEffect, useState } from 'react'
import { audio } from '@/lib/audio'
import { useStore } from '@/lib/store'
import Countdown from './Countdown'
import { Gift } from './Icons'

/** Màn hình mở đầu: tải tài nguyên, đếm ngược, nút bắt đầu (mở khoá âm thanh) */
export default function Intro() {
  const recipient = useStore((s) => s.recipient)
  const soundOn = useStore((s) => s.soundOn)
  const { progress, active } = useProgress()
  const [ready, setReady] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (progress >= 100 && !active) {
      const id = setTimeout(() => setReady(true), 400)
      return () => clearTimeout(id)
    }
  }, [progress, active])

  // dự phòng: nếu bộ đếm tải không báo 100% (mạng chậm/cache), vẫn cho phép bắt đầu
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 15000)
    return () => clearTimeout(id)
  }, [])

  if (gone) return null

  const begin = async () => {
    setLeaving(true)
    try {
      await audio.init()
      if (useStore.getState().soundOn) await audio.playMusic()
    } catch {
      /* trình duyệt chặn âm thanh — vẫn chạy phần hình */
    }
    useStore.getState().start()
    setTimeout(() => setGone(true), 1400)
  }

  return (
    <section className={`intro ${leaving ? 'is-leaving' : ''}`} aria-live="polite">
      <div className="intro-inner">
        <p className="eyebrow">✦ A Cinematic Christmas Card ✦</p>
        <h1 className="script-title">Merry Christmas</h1>
        {recipient && <p className="intro-to">Gửi {recipient}</p>}
        <p className="intro-lead">Tắt đèn, đeo tai nghe — và cùng bước vào một đêm Giáng Sinh 3D.</p>
        <Countdown />

        <button className="btn-primary" onClick={begin} disabled={!ready || leaving}>
          <Gift size={20} />
          {ready ? 'Mở thiệp Giáng Sinh' : `Đang chuẩn bị phép màu… ${Math.round(progress)}%`}
        </button>
        <div className="progress" aria-hidden>
          <span style={{ transform: `scaleX(${progress / 100})` }} />
        </div>
        <label className="intro-sound">
          <input
            type="checkbox"
            checked={soundOn}
            onChange={(e) => useStore.getState().setSound(e.target.checked)}
          />
          Phát nhạc &amp; hiệu ứng âm thanh
        </label>
      </div>
    </section>
  )
}
