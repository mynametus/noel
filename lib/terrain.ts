import { MathUtils } from 'three'

/** Độ cao địa hình tại toạ độ thế giới (x, z) — dùng chung cho mặt đất và việc đặt cây rừng */
export function terrainHeight(x: number, z: number) {
  const y = -z // mặt đất là CircleGeometry xoay -90° quanh trục X
  const r = Math.hypot(x, y)
  const hill = MathUtils.smoothstep(r, 14, 60)
  return (Math.sin(x * 0.08) * Math.cos(y * 0.07) * 2.2 + Math.sin(x * 0.21 + y * 0.13) * 0.6) * hill + hill * hill * 6
}

/** PRNG có seed để bố cục ổn định giữa các lần render */
export function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
