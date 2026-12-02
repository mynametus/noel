'use client'
import { useEffect, useRef } from 'react'

interface P {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  hue: number
  kind: 0 | 1 | 2 // 0 ✦ lấp lánh, 1 ♥ tim, 2 ❄ bông tuyết
  rot: number
  vr: number
}

const PASTEL = [350, 45, 200, 140, 280] // hồng, vàng, xanh băng, xanh lá, tím

function drawStar(g: CanvasRenderingContext2D, s: number) {
  g.beginPath()
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? s : s * 0.28
    const a = (i / 8) * Math.PI * 2
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  g.closePath()
  g.fill()
}
function drawHeart(g: CanvasRenderingContext2D, s: number) {
  g.beginPath()
  g.moveTo(0, s * 0.35)
  g.bezierCurveTo(-s * 1.1, -s * 0.35, -s * 0.45, -s * 1.1, 0, -s * 0.45)
  g.bezierCurveTo(s * 0.45, -s * 1.1, s * 1.1, -s * 0.35, 0, s * 0.35)
  g.fill()
}
function drawFlake(g: CanvasRenderingContext2D, s: number) {
  g.lineWidth = Math.max(1, s * 0.18)
  g.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3)
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, -s)
    g.moveTo(0, -s * 0.55)
    g.lineTo(s * 0.25, -s * 0.8)
    g.moveTo(0, -s * 0.55)
    g.lineTo(-s * 0.25, -s * 0.8)
    g.stroke()
  }
}

/** Lớp canvas 2D: vệt lấp lánh theo con trỏ + chùm tim/sao/bông tuyết khi bấm */
export default function CursorSparkles() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const canvas = ref.current!
    const g = canvas.getContext('2d')!
    const ps: P[] = []
    let raf = 0
    let last = performance.now()
    let lastMove = 0

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio, 2)
      canvas.width = innerWidth * dpr
      canvas.height = innerHeight * dpr
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()

    const add = (x: number, y: number, kind: P['kind'], speed: number) => {
      if (ps.length > 400) ps.shift()
      const a = Math.random() * Math.PI * 2
      const v = speed * (0.3 + Math.random() * 0.7)
      ps.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - (kind === 1 ? speed * 0.6 : 0),
        life: 0,
        max: 0.7 + Math.random() * 0.8,
        size: kind === 0 ? 3 + Math.random() * 4 : 6 + Math.random() * 7,
        hue: PASTEL[Math.floor(Math.random() * PASTEL.length)],
        kind,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 4,
      })
    }

    const onMove = (e: PointerEvent) => {
      const now = performance.now()
      if (now - lastMove < 16) return
      lastMove = now
      add(e.clientX, e.clientY, 0, 40)
      if (Math.random() > 0.7) add(e.clientX, e.clientY, 2, 30)
    }
    const onDown = (e: PointerEvent) => {
      for (let i = 0; i < 14; i++) add(e.clientX, e.clientY, (i % 3) as P['kind'], 260)
    }

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      g.clearRect(0, 0, innerWidth, innerHeight)
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]
        p.life += dt
        if (p.life > p.max) {
          ps.splice(i, 1)
          continue
        }
        p.vx *= Math.exp(-3 * dt)
        p.vy = p.vy * Math.exp(-3 * dt) + (p.kind === 1 ? -20 : 60) * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.rot += p.vr * dt
        const k = 1 - p.life / p.max
        g.save()
        g.translate(p.x, p.y)
        g.rotate(p.rot)
        g.globalAlpha = k
        const color = `hsl(${p.hue} 95% ${p.kind === 2 ? 92 : 75}%)`
        g.fillStyle = color
        g.strokeStyle = color
        g.shadowColor = color
        g.shadowBlur = 8
        const s = p.size * (0.6 + k * 0.4)
        if (p.kind === 0) drawStar(g, s)
        else if (p.kind === 1) drawHeart(g, s)
        else drawFlake(g, s)
        g.restore()
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return <canvas ref={ref} className="cursor-sparkles" aria-hidden />
}
