import * as THREE from 'three'
import { rng } from './terrain'

export interface FirOptions {
  height: number
  baseRadius: number
  /** độ cao bắt đầu tán lá */
  crownStart: number
  whorls: number
  branches: [number, number] // số cành ở tầng dưới cùng → tầng trên cùng
  tuftSpacing: number
  tuftScale: number
  /** thêm chùm lá kim mọc xiên hai bên cành (rậm, chân thực hơn) */
  sideTufts: boolean
  trunkRadius: number
  seed: number
  inner?: string
  outer?: string
}

/** Bán kính bao tán cây ở độ cao y */
export function firRadius(o: Pick<FirOptions, 'height' | 'baseRadius' | 'crownStart'>, y: number) {
  if (y < o.crownStart || y > o.height) return 0
  const t = (y - o.crownStart) / (o.height - o.crownStart)
  return o.baseRadius * Math.pow(1 - t, 0.95) + 0.08
}

/** Chùm lá kim mẫu: nón dẹt hở đáy, mũi hướng +X, gốc tại gốc toạ độ */
function tuftTemplate() {
  const len = 0.42
  const g = new THREE.ConeGeometry(0.11, len, 5, 1, true)
  g.rotateZ(-Math.PI / 2)
  g.translate(len / 2, 0, 0)
  g.scale(1, 0.55, 1)
  return { g, len }
}

/**
 * Dựng cây linh sam thủ tục: thân + các tầng cành (whorl) rủ xuống, mỗi cành gồm nhiều chùm lá kim.
 * Trả về một BufferGeometry đã gộp (có vertex color) — dùng được cho Mesh lẫn InstancedMesh.
 */
export function buildFir(o: FirOptions) {
  const rand = rng(o.seed)
  const { g: tpl, len: tplLen } = tuftTemplate()
  const tPos = tpl.attributes.position as THREE.BufferAttribute
  const tNor = tpl.attributes.normal as THREE.BufferAttribute
  const tIdx = tpl.index!.array

  const inner = new THREE.Color(o.inner ?? '#0b2a1a')
  const outer = new THREE.Color(o.outer ?? '#2f6b3a')

  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const indices: number[] = []

  const m = new THREE.Matrix4()
  const nm = new THREE.Matrix3()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const v = new THREE.Vector3()
  const c = new THREE.Color()
  const tmpC = new THREE.Color()

  const addTuft = (pos: THREE.Vector3, yaw: number, pitch: number, roll: number, scale: number, shade: number) => {
    e.set(0, yaw, pitch, 'YZX')
    q.setFromEuler(e)
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll))
    m.compose(pos, q, new THREE.Vector3(scale, scale, scale * (0.9 + rand() * 0.3)))
    nm.getNormalMatrix(m)
    const base = positions.length / 3
    c.copy(inner).lerp(outer, shade)
    const bright = 0.82 + rand() * 0.3
    for (let i = 0; i < tPos.count; i++) {
      v.fromBufferAttribute(tPos, i).applyMatrix4(m)
      positions.push(v.x, v.y, v.z)
      v.fromBufferAttribute(tNor, i).applyMatrix3(nm).normalize()
      normals.push(v.x, v.y, v.z)
      const tip = tPos.getX(i) / tplLen // 0 gốc → 1 ngọn
      tmpC.copy(c).multiplyScalar(bright * (0.75 + tip * 0.5))
      colors.push(tmpC.r, tmpC.g, tmpC.b)
    }
    for (let k = 0; k < tIdx.length; k++) indices.push(base + tIdx[k])
  }

  // --- tầng cành
  for (let i = 0; i < o.whorls; i++) {
    const t = i / (o.whorls - 1)
    const y = o.crownStart + t * (o.height - o.crownStart) * 0.96
    const R = firRadius(o, y)
    const count = Math.max(3, Math.round(THREE.MathUtils.lerp(o.branches[0], o.branches[1], t)))
    for (let j = 0; j < count; j++) {
      const a = (j / count) * Math.PI * 2 + rand() * 0.5 + i * 0.7
      const L = R * (0.82 + rand() * 0.3)
      const droop = 0.18 + rand() * 0.22 + (1 - t) * 0.15
      const n = Math.max(2, Math.round(L / o.tuftSpacing))
      for (let k = 0; k < n; k++) {
        const s = (k + 0.65) / n
        const d = L * s
        const p = new THREE.Vector3(Math.cos(a) * d, y - droop * d * s + (rand() - 0.5) * 0.06, Math.sin(a) * d)
        const scale = o.tuftScale * (0.65 + 0.55 * s) * (1 - t * 0.35)
        const pitch = -droop * 0.9 + (rand() - 0.5) * 0.35 // chúc xuống theo cành
        // three: yaw quanh Y với góc -a để mũi +X hướng ra ngoài theo phương a
        addTuft(p, -a + (rand() - 0.5) * 0.25, pitch, rand() * Math.PI, scale, 0.25 + s * 0.75)
        if (o.sideTufts && k > 0) {
          for (const side of [-1, 1]) {
            addTuft(p, -a + side * (0.85 + rand() * 0.3), pitch - 0.15, rand() * Math.PI, scale * 0.78, 0.2 + s * 0.6)
          }
        }
      }
    }
  }
  // --- ngọn cây
  for (let k = 0; k < 6; k++) {
    addTuft(new THREE.Vector3(0, o.height - 0.35 + k * 0.03, 0), (k / 6) * Math.PI * 2, 1.2, 0, o.tuftScale * 0.7, 0.8)
  }

  const foliage = new THREE.BufferGeometry()
  foliage.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  foliage.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  foliage.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  foliage.setIndex(indices)

  // --- thân cây
  const trunk = new THREE.CylinderGeometry(0.035, o.trunkRadius, o.height * 0.97, 10, 6)
  trunk.translate(0, (o.height * 0.97) / 2, 0)
  const tc = new Float32Array(trunk.attributes.position.count * 3)
  for (let i = 0; i < trunk.attributes.position.count; i++) {
    c.set('#3a2618').multiplyScalar(0.8 + rand() * 0.4).toArray(tc, i * 3)
  }
  trunk.setAttribute('color', new THREE.BufferAttribute(tc, 3))
  trunk.deleteAttribute('uv')

  const merged = mergeTwo(foliage, trunk)
  merged.computeBoundingSphere()
  return merged
}

function mergeTwo(a: THREE.BufferGeometry, b: THREE.BufferGeometry) {
  const out = new THREE.BufferGeometry()
  for (const name of ['position', 'normal', 'color']) {
    const A = a.getAttribute(name).array as ArrayLike<number>
    const B = b.getAttribute(name).array as ArrayLike<number>
    const arr = new Float32Array(A.length + B.length)
    arr.set(A)
    arr.set(B, A.length)
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3))
  }
  const offset = a.getAttribute('position').count
  const ia = a.index!.array
  const ib = b.index!.array
  const idx = new Uint32Array(ia.length + ib.length)
  idx.set(ia)
  for (let i = 0; i < ib.length; i++) idx[ia.length + i] = ib[i] + offset
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}
