'use client'
import { useEffect, useState } from 'react'

function nextChristmas(now: Date) {
  const y = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear()
  return new Date(y, 11, 25, 0, 0, 0)
}

/** Đếm ngược tới 25/12 (giờ địa phương của người xem) */
export default function Countdown() {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  if (!now) return null

  if (now.getMonth() === 11 && (now.getDate() === 24 || now.getDate() === 25)) {
    return <p className="countdown is-today">✦ Giáng Sinh đã đến rồi! ✦</p>
  }
  const diff = nextChristmas(now).getTime() - now.getTime()
  const d = Math.floor(diff / 86400000)
  const h = Math.floor((diff / 3600000) % 24)
  const m = Math.floor((diff / 60000) % 60)
  const s = Math.floor((diff / 1000) % 60)
  const cells: [number, string][] = [
    [d, 'ngày'],
    [h, 'giờ'],
    [m, 'phút'],
    [s, 'giây'],
  ]
  return (
    <div className="countdown" aria-label="Thời gian còn lại tới Giáng Sinh">
      {cells.map(([v, l]) => (
        <div key={l} className="countdown-cell">
          <span className="countdown-num">{String(v).padStart(2, '0')}</span>
          <span className="countdown-label">{l}</span>
        </div>
      ))}
    </div>
  )
}
