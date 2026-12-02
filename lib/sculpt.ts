import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Công cụ "điêu khắc" hình hữu cơ bằng code:
 *  - keys(): đường cong 1D mượt (Hermite/Catmull) qua các mốc (t, giá trị)
 *  - sweep(): ống quét dọc xương sống cong, tiết diện elip thay đổi, hai đầu bo tròn,
 *             tô màu theo hướng bề mặt (bụng sáng, lưng tối…) → thân liền khối, mềm mại
 *  - revolve(): khối tròn xoay có biến dạng (nếp áo, nếp bao tải)
 */

export type Key = [number, number]

/** Nội suy mượt qua các mốc (t tăng dần) */
export function keys(k: Key[]) {
  const n = k.length
  const slope = (i: number) => {
    const a = k[Math.max(0, i - 1)]
    const b = k[Math.min(n - 1, i + 1)]
    return b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0])
  }
  return (t: number) => {
    if (t <= k[0][0]) return k[0][1]
    if (t >= k[n - 1][0]) return k[n - 1][1]
    let i = 0
    while (i < n - 2 && t > k[i + 1][0]) i++
    const [t1, v1] = k[i]
    const [t2, v2] = k[i + 1]
    const h = t2 - t1
    const s = (t - t1) / h
    const s2 = s * s
    const s3 = s2 * s
    return (2 * s3 - 3 * s2 + 1) * v1 + (s3 - 2 * s2 + s) * h * slope(i) + (-2 * s3 + 3 * s2) * v2 + (s3 - s2) * h * slope(i + 1)
  }
}

export const smooth01 = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

export interface SweepOpts {
  /** bán kính ngang (theo trục `ref`) tại t∈[0,1] */
  rx: (t: number) => number
  /** bán kính dọc; mặc định = rx */
  ry?: (t: number) => number
  tubular?: number
  radial?: number
  /** tỉ lệ chiều dài bo tròn ở đầu / cuối (0 = để hở) */
  caps?: [number, number]
  /** trục ngang cố định (sinh vật đối xứng trong mặt phẳng YZ → trục X) */
  ref?: THREE.Vector3
  /** chỉ quét một đoạn của xương sống */
  range?: [number, number]
  /** hệ số bán kính theo (t, góc) — nếp gấp, gợn lông */
  displace?: (t: number, a: number) => number
  /** màu đỉnh theo (t, hướng pháp tuyến cục bộ) */
  color?: (t: number, dir: THREE.Vector3) => THREE.Color
}

const dome = (u: number, e: number) => (e > 0 && u < e ? Math.sqrt(Math.max(0, 1 - ((e - u) / e) ** 2)) : 1)

export function sweep(points: THREE.Vector3Tuple[], o: SweepOpts) {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(...p)),
    false,
    'centripetal',
  )
  const N = o.tubular ?? 64
  const R = o.radial ?? 24
  const [r0, r1] = o.range ?? [0, 1]
  const [cs, ce] = o.caps ?? [0, 0]
  const ry = o.ry ?? o.rx

  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const P = new THREE.Vector3()
  const T = new THREE.Vector3()
  const B = new THREE.Vector3()
  const Nn = new THREE.Vector3()
  const dir = new THREE.Vector3()
  const tmp = new THREE.Vector3()

  // trục ngang khởi tạo cho khung vận chuyển song song
  curve.getTangentAt(r0, T)
  if (o.ref) B.copy(o.ref)
  else {
    const ax = Math.abs(T.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1)
    B.copy(ax)
  }

  for (let i = 0; i <= N; i++) {
    const s = i / N
    const u = 0.5 - 0.5 * Math.cos(Math.PI * s) // dày hơn ở hai đầu → đầu bo tròn mịn
    const t = r0 + (r1 - r0) * u
    curve.getPointAt(t, P)
    curve.getTangentAt(t, T)
    if (o.ref) B.copy(o.ref)
    B.addScaledVector(T, -T.dot(B)).normalize()
    Nn.crossVectors(T, B).normalize()
    const cap = Math.min(dome(u, cs), dome(1 - u, ce))
    const ax = o.rx(t) * cap
    const ay = ry(t) * cap
    for (let j = 0; j < R; j++) {
      const a = (j / R) * Math.PI * 2
      const c = Math.cos(a)
      const sn = Math.sin(a)
      const d = o.displace ? o.displace(t, a) : 1
      tmp.copy(P).addScaledVector(B, c * ax * d).addScaledVector(Nn, sn * ay * d)
      pos.push(tmp.x, tmp.y, tmp.z)
      uv.push(s, j / R)
      if (o.color) {
        dir
          .copy(B)
          .multiplyScalar(c / Math.max(ax, 1e-4))
          .addScaledVector(Nn, sn / Math.max(ay, 1e-4))
          .normalize()
        const k = o.color(t, dir)
        col.push(k.r, k.g, k.b)
      }
    }
  }
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < R; j++) {
      const a = i * R + j
      const b = (i + 1) * R + j
      const c = (i + 1) * R + ((j + 1) % R)
      const d = i * R + ((j + 1) % R)
      idx.push(a, d, b, d, c, b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  if (o.color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/**
 * Khối tròn xoay quanh trục Y từ profile [bán kính, y] (từ dưới lên).
 * `disp(y, φ)` nhân bán kính — φ = 0 là hướng +Z (mặt trước).
 */
export function revolve(profile: [number, number][], radial = 48, disp?: (y: number, phi: number) => number, color?: (y: number, phi: number) => THREE.Color) {
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  profile.forEach(([r, y]) => {
    for (let j = 0; j < radial; j++) {
      const phi = (j / radial) * Math.PI * 2
      const k = r * (disp ? disp(y, phi) : 1)
      pos.push(Math.sin(phi) * k, y, Math.cos(phi) * k)
      if (color) {
        const c = color(y, phi)
        col.push(c.r, c.g, c.b)
      }
    }
  })
  for (let i = 0; i < profile.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j
      const b = (i + 1) * radial + j
      const c = (i + 1) * radial + ((j + 1) % radial)
      const d = i * radial + ((j + 1) % radial)
      idx.push(a, d, b, d, c, b)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  if (color) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Lấy mẫu một hàm bán kính r(y) thành profile cho revolve() */
export function profileOf(r: (y: number) => number, y0: number, y1: number, steps = 40, closeBottom = true, closeTop = true) {
  const out: [number, number][] = []
  if (closeBottom) out.push([0.0005, y0])
  for (let i = 0; i <= steps; i++) {
    const y = y0 + ((y1 - y0) * i) / steps
    out.push([r(y), y])
  }
  if (closeTop) out.push([0.0005, y1])
  return out
}

/** Gộp nhiều quả cầu thành một cụm bông xù (râu, tóc, lông đuôi) */
export function puffCluster(puffs: { p: THREE.Vector3Tuple; r: number; s?: THREE.Vector3Tuple }[], seg = 18) {
  const parts = puffs.map(({ p, r, s }) => {
    const g = new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75))
    if (s) g.scale(...s)
    g.translate(...p)
    return g
  })
  const merged = mergeGeometries(parts)!
  parts.forEach((g) => g.dispose())
  return merged
}

export function merge(geos: THREE.BufferGeometry[]) {
  const m = mergeGeometries(geos)!
  geos.forEach((g) => g.dispose())
  return m
}

/** Hàm tạo một lần (lazy singleton) — hình học dùng chung cho nhiều thể hiện */
export function once<T>(f: () => T) {
  let v: T | undefined
  return () => (v ??= f())
}
