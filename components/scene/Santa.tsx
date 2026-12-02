'use client'
import { Line, RoundedBox, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { audio } from '@/lib/audio'
import { SANTA_CHAPTER } from '@/lib/chapters'
import { burstBus, presentDropBus, santaWorld } from '@/lib/bus'
import { keys, merge, once, profileOf, puffCluster, revolve, smooth01, sweep } from '@/lib/sculpt'
import { useStore } from '@/lib/store'
import { canInteract, hoverProps, SpeechBubble, useBubble } from './cute/helpers'
import type { ThreeEvent } from '@react-three/fiber'

/** Đặt file GLB (ví dụ tải từ Sketchfab) tại đây để thay thế xe tuần lộc dựng bằng code */
const OPTIONAL_GLB = '/models/santa.glb'

const SPEED = 15 // đơn vị/giây
const SCALE = 3

// Đường bay khép kín — đoạn P0→P1 cắt ngang mặt trăng khi nhìn từ camera chương "Santa"
const PATH = new THREE.CatmullRomCurve3(
  [
    [-95, 36, -62],
    [-42, 34, -80],
    [-8, 29, -62],
    [22, 25, -32],
    [36, 21, 4],
    [16, 19, 30],
    [-24, 22, 26],
    [-52, 27, -8],
    [-85, 33, -38],
  ].map((p) => new THREE.Vector3(...(p as THREE.Vector3Tuple))),
  true,
  'centripetal',
)
const PATH_LEN = PATH.getLength()

/** Santa vẫy tay (thời điểm bắt đầu, giây) — đặt khi thả quà */
const wave = { at: -10 }

// ------------------------------------------------------------ vật liệu --------
const phys = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(o)
const X = new THREE.Vector3(1, 0, 0)
const C = (hex: string) => new THREE.Color(hex)
const M = {
  // nhung đỏ: sheen hồng ở rìa như vải thật
  red: phys({ color: '#a3101e', roughness: 0.78, sheen: 1, sheenColor: C('#ff7d8b'), sheenRoughness: 0.4 }),
  // thân xe sơn mài bóng
  sleigh: phys({ color: '#86101d', roughness: 0.22, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.2 }),
  gold: phys({ color: '#e7b85a', metalness: 1, roughness: 0.26, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
  // lông trắng xù
  fur: phys({ color: '#f4f4f7', roughness: 0.95, sheen: 1, sheenColor: C('#ffffff'), sheenRoughness: 0.85 }),
  skin: phys({ color: '#f1c0a0', roughness: 0.5, sheen: 0.7, sheenColor: C('#ffc2ad'), sheenRoughness: 0.5 }),
  cheek: phys({ color: '#f39a95', roughness: 0.5, sheen: 0.6, sheenColor: C('#ffd0c8') }),
  noseSkin: phys({ color: '#ec9b86', roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
  eye: phys({ color: '#120d10', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.2 }),
  catch: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
  belt: phys({ color: '#17110f', roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.25 }),
  mitt: phys({ color: '#1f5a33', roughness: 0.7, sheen: 1, sheenColor: C('#6fd49a'), sheenRoughness: 0.45 }),
  cushion: phys({ color: '#0e3520', roughness: 0.85, sheen: 0.8, sheenColor: C('#3f9a66'), sheenRoughness: 0.5 }),
  sack: phys({ color: '#86603a', roughness: 0.95, sheen: 0.6, sheenColor: C('#d8b48a'), sheenRoughness: 0.7 }),
  // lông tuần lộc: màu đỉnh (lưng nâu đậm → bụng kem), sheen ấm
  deer: phys({ color: '#ffffff', vertexColors: true, roughness: 0.82, sheen: 1, sheenColor: C('#e2b383'), sheenRoughness: 0.55 }),
  tailFur: phys({ color: '#fbf6ee', roughness: 0.95, sheen: 1, sheenColor: C('#ffffff'), sheenRoughness: 0.9 }),
  earIn: phys({ color: '#e7a898', roughness: 0.7, sheen: 0.8, sheenColor: C('#ffd8cc') }),
  antler: phys({ color: '#dcc6a0', roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.35 }),
  hoof: phys({ color: '#2a1d16', roughness: 0.35, clearcoat: 0.7, clearcoatRoughness: 0.3 }),
  leather: phys({ color: '#9b1b22', roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }),
  blackNose: phys({ color: '#1b1214', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.2 }),
  nose: new THREE.MeshStandardMaterial({ color: '#ff1a1a', emissive: '#ff1a1a', emissiveIntensity: 6, toneMapped: false }),
}

// ============================================================== TUẦN LỘC ======
const DEER_DARK = C('#5a3720')
const DEER_MID = C('#8a5a33')
const DEER_LIGHT = C('#ead6b6')

const deerGeo = once(() => {
  // Thân + cổ: một khối liền, tiết diện elip, mông bo tròn, ngực nở, cổ thon dần
  const torso = sweep(
    [
      [0, 0.07, -0.52],
      [0, 0.02, -0.3],
      [0, 0, 0],
      [0, 0.05, 0.27],
      [0, 0.18, 0.47],
      [0, 0.38, 0.58],
      [0, 0.53, 0.64],
    ],
    {
      ref: X,
      tubular: 80,
      radial: 32,
      caps: [0.13, 0.05],
      rx: keys([[0, 0.17], [0.15, 0.2], [0.4, 0.205], [0.55, 0.185], [0.68, 0.125], [0.85, 0.095], [1, 0.1]]),
      ry: keys([[0, 0.19], [0.15, 0.235], [0.4, 0.245], [0.55, 0.225], [0.68, 0.14], [0.85, 0.105], [1, 0.105]]),
      color: (t, d) => {
        // bụng & yếm cổ sáng màu, lưng đậm, chuyển mềm
        const under = -d.y * 0.9 + (t > 0.45 ? d.z * 0.7 : 0)
        const light = smooth01(0.3, 0.8, under)
        const back = smooth01(0.2, 0.9, d.y)
        return DEER_MID.clone().lerp(DEER_DARK, back * 0.7).lerp(DEER_LIGHT, light)
      },
    },
  )
  // Đầu: hộp sọ tròn, mõm thon — bo tròn hai đầu
  const head = sweep(
    [
      [0, 0.63, 0.53],
      [0, 0.63, 0.66],
      [0, 0.575, 0.82],
      [0, 0.515, 0.95],
    ],
    {
      ref: X,
      tubular: 48,
      radial: 32,
      caps: [0.3, 0.2],
      rx: keys([[0, 0.12], [0.35, 0.14], [0.7, 0.092], [1, 0.078]]),
      ry: keys([[0, 0.125], [0.35, 0.135], [0.7, 0.092], [1, 0.082]]),
      color: (t, d) => {
        const muzzle = smooth01(0.62, 0.85, t)
        const chin = smooth01(0.2, 0.75, -d.y)
        const top = smooth01(0.3, 0.9, d.y)
        return DEER_MID.clone().lerp(DEER_DARK, top * 0.6).lerp(DEER_LIGHT, Math.max(muzzle * 0.85, chin * 0.8))
      },
    },
  )
  const legColor = (t: number, d: THREE.Vector3) =>
    DEER_MID.clone()
      .lerp(DEER_DARK, smooth01(0.0, 0.5, t) * 0.6 + d.z * 0.05)
      .lerp(DEER_LIGHT, smooth01(0.7, 0.88, t))
  const upperFront = sweep(
    [
      [0, 0.12, 0],
      [0, -0.06, 0.012],
      [0, -0.22, 0],
    ],
    { ref: X, radial: 18, tubular: 24, caps: [0.25, 0.2], rx: keys([[0, 0.085], [0.5, 0.058], [1, 0.042]]), color: () => DEER_MID },
  )
  const upperHind = sweep(
    [
      [0, 0.14, 0.02],
      [0, -0.06, 0.02],
      [0, -0.22, -0.01],
    ],
    { ref: X, radial: 18, tubular: 24, caps: [0.25, 0.2], rx: keys([[0, 0.088], [0.45, 0.064], [1, 0.042]]), ry: keys([[0, 0.12], [0.45, 0.075], [1, 0.042]]), color: () => DEER_MID },
  )
  const lower = sweep(
    [
      [0, 0.02, 0],
      [0, -0.11, 0.006],
      [0, -0.23, 0],
    ],
    { ref: X, radial: 16, tubular: 24, caps: [0.2, 0.06], rx: keys([[0, 0.04], [0.55, 0.03], [0.85, 0.034], [1, 0.036]]), color: legColor },
  )
  const hoof = revolve(
    profileOf(keys([[0, 0.03], [0.03, 0.038], [0.06, 0.034]]), 0, 0.065, 8),
    20,
  ).translate(0, -0.29, 0)

  // Gạc: nhánh chính cong + 2 chạc, đầu nhánh bo tròn
  const beam = sweep(
    [
      [0, -0.02, 0],
      [0.05, 0.12, -0.03],
      [0.13, 0.23, -0.08],
      [0.2, 0.3, -0.06],
      [0.25, 0.4, 0.01],
    ],
    { radial: 12, tubular: 40, caps: [0.02, 0.1], rx: keys([[0, 0.026], [1, 0.012]]) },
  )
  const tine1 = sweep(
    [
      [0.08, 0.17, -0.05],
      [0.1, 0.26, 0.02],
      [0.085, 0.33, 0.07],
    ],
    { radial: 10, tubular: 16, caps: [0.05, 0.25], rx: keys([[0, 0.016], [1, 0.008]]) },
  )
  const tine2 = sweep(
    [
      [0.17, 0.27, -0.07],
      [0.2, 0.33, -0.14],
      [0.18, 0.39, -0.19],
    ],
    { radial: 10, tubular: 16, caps: [0.05, 0.25], rx: keys([[0, 0.014], [1, 0.007]]) },
  )
  const antler = merge([beam, tine1, tine2])

  const ear = new THREE.SphereGeometry(0.075, 24, 16).scale(0.55, 1.25, 0.26).translate(0, 0.08, 0)
  const earIn = new THREE.SphereGeometry(0.06, 20, 14).scale(0.4, 1.0, 0.12).translate(0, 0.085, 0.012)
  const tail = puffCluster([
    { p: [0, 0, 0], r: 0.06, s: [0.85, 1.1, 0.7] },
    { p: [0.025, 0.03, -0.015], r: 0.04 },
    { p: [-0.025, 0.035, -0.01], r: 0.038 },
    { p: [0, 0.06, -0.02], r: 0.035 },
  ])
  return { torso, head, upperFront, upperHind, lower, hoof, antler, ear, earIn, tail }
})

const HEAD_PIVOT: THREE.Vector3Tuple = [0, 0.52, 0.64]
const sp = (x: number) => Math.pow(Math.max(0, x), 1.3)

function Reindeer({ position, phase, rudolph }: { position: THREE.Vector3Tuple; phase: number; rudolph?: boolean }) {
  const g = deerGeo()
  const body = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)
  const ears = useRef<THREE.Group[]>([])
  const eyes = useRef<THREE.Group[]>([])
  const uppers = useRef<THREE.Group[]>([])
  const lowers = useRef<THREE.Group[]>([])

  // [x, y, z, lệch pha, chân trước?]
  const legs: [number, number, number, number, boolean][] = [
    [-0.105, -0.07, 0.3, 0, true],
    [0.105, -0.07, 0.3, 0.45, true],
    [-0.088, -0.05, -0.33, Math.PI, false],
    [0.088, -0.05, -0.33, Math.PI + 0.45, false],
  ]

  useFrame(({ clock }) => {
    const sec = clock.elapsedTime
    const t = sec * 8.5 + phase
    // phi nước đại: thân nhún + chúi nhẹ, đầu bù ngược để giữ thăng bằng
    const pitch = Math.sin(t + 1.3) * 0.075
    body.current!.position.y = Math.sin(t) * 0.045
    body.current!.rotation.x = pitch
    head.current!.rotation.x = -pitch * 1.3 + Math.sin(t + 2.3) * 0.05
    head.current!.rotation.y = Math.sin(sec * 0.7 + phase) * 0.12
    tail.current!.rotation.x = -0.5 + Math.sin(t * 2) * 0.25
    ears.current.forEach((e, i) => {
      const s = i === 0 ? 1 : -1
      e.rotation.z = s * (1.0 + Math.sin(t + 3 + i) * 0.12)
      e.rotation.x = -0.35 + Math.sin(t + 2.6) * 0.1
    })
    // chớp mắt
    const blink = (sec + phase * 1.7) % 3.6 < 0.13 ? 0.12 : 1
    eyes.current.forEach((e) => (e.scale.y = blink))
    legs.forEach(([, , , off, front], i) => {
      const u = uppers.current[i]
      const l = lowers.current[i]
      if (!u || !l) return
      const ph = t + off
      if (front) {
        u.rotation.x = 0.1 + Math.sin(ph) * 0.62
        l.rotation.x = 0.12 + sp(-Math.cos(ph)) * 1.25
      } else {
        u.rotation.x = 0.05 + Math.sin(ph) * 0.55
        l.rotation.x = -(0.12 + sp(-Math.cos(ph)) * 0.95)
      }
    })
  })

  return (
    <group position={position}>
      <group ref={body}>
        <mesh geometry={g.torso} material={M.deer} castShadow />
        {/* đai yên + chuông cổ */}
        <mesh material={M.leather} position={[0, 0.02, 0.12]} scale={[0.21, 0.25, 0.3]}>
          <torusGeometry args={[1, 0.1, 12, 56]} />
        </mesh>
        <mesh material={M.gold} position={[0, 0.268, 0.12]} scale={[1, 0.7, 1.2]}>
          <sphereGeometry args={[0.03, 14, 10]} />
        </mesh>
        <mesh material={M.leather} position={[0, 0.28, 0.525]} rotation-x={-1.07} scale={[0.118, 0.118, 0.25]}>
          <torusGeometry args={[1, 0.13, 10, 40]} />
        </mesh>
        <mesh material={M.gold} position={[0, 0.218, 0.639]}>
          <sphereGeometry args={[0.035, 18, 14]} />
        </mesh>
        {/* đuôi bông */}
        <group ref={tail} position={[0, 0.16, -0.47]}>
          <mesh geometry={g.tail} material={M.tailFur} />
        </group>

        {/* đầu: xoay quanh gốc cổ */}
        <group ref={head} position={HEAD_PIVOT}>
          <group position={[-HEAD_PIVOT[0], -HEAD_PIVOT[1], -HEAD_PIVOT[2]]}>
            <mesh geometry={g.head} material={M.deer} castShadow />
            {[-1, 1].map((s, i) => (
              <group key={s}>
                {/* mắt to tròn long lanh */}
                <group
                  position={[s * 0.088, 0.645, 0.77]}
                  rotation={[0, s * 0.55, 0]}
                  ref={(e) => {
                    if (e) eyes.current[i] = e
                  }}
                >
                  <mesh material={M.eye} scale={[1, 1.18, 0.7]}>
                    <sphereGeometry args={[0.033, 20, 16]} />
                  </mesh>
                  <mesh material={M.catch} position={[-s * 0.006, 0.013, 0.022]}>
                    <sphereGeometry args={[0.009, 8, 6]} />
                  </mesh>
                </group>
                {/* tai cụp mềm */}
                <group
                  position={[s * 0.105, 0.71, 0.6]}
                  ref={(e) => {
                    if (e) ears.current[i] = e
                  }}
                >
                  <mesh geometry={g.ear} material={M.deer} />
                  <mesh geometry={g.earIn} material={M.earIn} />
                </group>
                <group position={[s * 0.055, 0.73, 0.56]} rotation={[-0.15, 0, 0]} scale={[s, 1, 1]}>
                  <mesh geometry={g.antler} material={M.antler} castShadow />
                </group>
              </group>
            ))}
            <mesh material={rudolph ? M.nose : M.blackNose} position={[0, 0.54, rudolph ? 0.945 : 0.94]} scale={[1.15, 0.9, 0.9]}>
              <sphereGeometry args={[rudolph ? 0.055 : 0.04, 20, 14]} />
            </mesh>
            {rudolph && <pointLight color="#ff2020" intensity={3} distance={3} position={[0, 0.52, 1.24]} />}
          </group>
        </group>

        {/* chân: đùi + cẳng (gập khớp gối) + móng */}
        {legs.map(([x, y, z, , front], i) => (
          <group
            key={i}
            position={[x, y, z]}
            ref={(e) => {
              if (e) uppers.current[i] = e
            }}
          >
            <mesh geometry={front ? g.upperFront : g.upperHind} material={M.deer} castShadow />
            <group
              position-y={-0.22}
              ref={(e) => {
                if (e) lowers.current[i] = e
              }}
            >
              <mesh geometry={g.lower} material={M.deer} />
              <mesh geometry={g.hoof} material={M.hoof} />
            </group>
          </group>
        ))}
      </group>
    </group>
  )
}

// ============================================================ ÔNG GIÀ NOEL ====
/** Bán kính áo choàng theo độ cao: bụng tròn, vai xuôi */
const coatR = keys([[0, 0.37], [0.06, 0.445], [0.15, 0.475], [0.3, 0.49], [0.45, 0.455], [0.58, 0.38], [0.68, 0.28], [0.75, 0.16], [0.8, 0.05]])
/** Biến dạng áo: bụng phệ phía trước, lưng phẳng hơn, nếp vải ở vạt dưới */
const coatDisp = (y: number, phi: number) => {
  const front = Math.max(0, Math.cos(phi))
  const back = Math.max(0, -Math.cos(phi))
  const belly = 0.085 * front * front * Math.exp(-(((y - 0.3) / 0.16) ** 2))
  const folds = 0.016 * Math.sin(9 * phi + 1.3) * (1 - smooth01(0, 0.26, y))
  const shoulder = 0.01 * Math.sin(6 * phi) * smooth01(0.5, 0.7, y)
  return 1 + belly - 0.05 * back + folds + shoulder
}

const santaGeo = once(() => {
  const coat = revolve(profileOf(coatR, 0, 0.8, 48), 64, coatDisp)
  const band = (y0: number, y1: number, lift: number) =>
    revolve(
      [
        [coatR(y0) - 0.004, y0 - 0.006],
        [coatR(y0) + lift * 0.8, y0 + 0.004],
        [coatR((y0 + y1) / 2) + lift, (y0 + y1) / 2],
        [coatR(y1) + lift * 0.8, y1 - 0.004],
        [coatR(y1) - 0.004, y1 + 0.006],
      ],
      64,
      coatDisp,
    )
  const belt = band(0.27, 0.36, 0.034)
  const hem = band(0.0, 0.11, 0.05)
  // nẹp lông trắng dọc thân trước
  const trimPts: THREE.Vector3Tuple[] = []
  for (let i = 0; i <= 8; i++) {
    const y = 0.72 - (i / 8) * 0.7
    trimPts.push([0, y, coatR(y) * coatDisp(y, 0) + 0.006])
  }
  const trim = sweep(trimPts, { ref: X, radial: 18, tubular: 48, caps: [0.05, 0.05], rx: () => 0.065, ry: () => 0.026 })

  // tay áo cong, bo đầu vai, cổ tay lông trắng
  const armPts: THREE.Vector3Tuple[] = [
    [0, 0.05, 0],
    [0.06, -0.12, 0.06],
    [0.04, -0.2, 0.22],
    [-0.02, -0.2, 0.36],
  ]
  const sleeve = sweep(armPts, { radial: 24, tubular: 40, caps: [0.15, 0], rx: keys([[0, 0.095], [0.5, 0.082], [1, 0.072]]) })
  const cuff = sweep(armPts, { radial: 24, tubular: 12, range: [0.8, 0.98], caps: [0.3, 0.3], rx: () => 0.098 })
  const mitt = puffCluster([
    { p: [-0.025, -0.205, 0.41], r: 0.07, s: [0.95, 0.85, 1.15] },
    { p: [0.03, -0.18, 0.4], r: 0.03, s: [1, 1.2, 1] },
  ])

  // râu bông xù: khối chính + các búp lông quanh viền
  const puffs: { p: THREE.Vector3Tuple; r: number; s?: THREE.Vector3Tuple }[] = [{ p: [0, -0.14, 0.07], r: 0.19, s: [1.08, 1.1, 0.72] }]
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (1.08 + (0.84 * i) / 12)
    const jit = Math.sin(i * 12.9898) * 0.5 + 0.5
    puffs.push({ p: [Math.cos(a) * 0.19, -0.1 + Math.sin(a) * 0.2, 0.1 + 0.05 * Math.abs(Math.sin(a))], r: 0.058 + jit * 0.03 })
  }
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.25 + (0.5 * i) / 6)
    puffs.push({ p: [Math.cos(a) * 0.1, -0.2 + Math.sin(a) * 0.12, 0.17], r: 0.055 })
  }
  const beard = puffCluster(puffs)
  const hair = puffCluster([
    { p: [0.17, -0.01, -0.03], r: 0.07 },
    { p: [-0.17, -0.01, -0.03], r: 0.07 },
    { p: [0.12, -0.05, -0.12], r: 0.075 },
    { p: [-0.12, -0.05, -0.12], r: 0.075 },
    { p: [0, -0.04, -0.16], r: 0.08 },
  ])
  const mustache = sweep(
    [
      [0, -0.04, 0.205],
      [0.07, -0.06, 0.195],
      [0.13, -0.045, 0.155],
      [0.165, 0.005, 0.11],
    ],
    { radial: 16, tubular: 24, caps: [0.15, 0.25], rx: keys([[0, 0.032], [0.4, 0.042], [1, 0.016]]) },
  )
  // mũ mềm rủ xuống phía sau, có nếp
  const hat = sweep(
    [
      [0, 0.09, 0],
      [0, 0.26, -0.03],
      [0, 0.36, -0.13],
      [0, 0.35, -0.26],
      [0, 0.24, -0.33],
    ],
    {
      ref: X,
      radial: 28,
      tubular: 48,
      caps: [0, 0.08],
      rx: keys([[0, 0.182], [0.25, 0.155], [0.55, 0.1], [1, 0.042]]),
      displace: (t, a) => 1 + 0.035 * Math.sin(5 * a + t * 9) * (1 - t),
    },
  )
  // bao quà: thắt cổ, nhăn vải
  const sackR = keys([[0, 0.24], [0.04, 0.33], [0.15, 0.42], [0.33, 0.465], [0.5, 0.42], [0.63, 0.3], [0.71, 0.15], [0.75, 0.1], [0.8, 0.13], [0.86, 0.19], [0.9, 0.15], [0.915, 0.05]])
  const sack = revolve(
    profileOf(sackR, 0, 0.915, 60),
    72,
    (y, phi) => 1 + 0.05 * Math.sin(3 * phi + 1) * Math.sin(y * 6) + 0.035 * Math.sin(11 * phi) * smooth01(0.6, 0.76, y) + 0.02 * Math.sin(7 * phi + y * 9),
  )
  return { coat, belt, hem, trim, sleeve, cuff, mitt, beard, hair, mustache, hat, sack }
})

function SantaArm({ side }: { side: 1 | -1 }) {
  const g = santaGeo()
  const arm = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const w = performance.now() / 1000 - wave.at
    const a = arm.current!
    // cầm cương: giật nhẹ nhịp nhàng
    let rx = -0.05 + Math.sin(t * 4 + (side > 0 ? 0 : 0.6)) * 0.07
    let rz = 0
    if (side > 0 && w >= 0 && w < 2.4) {
      // vẫy tay chào: giơ lên - lắc - hạ xuống mềm mại
      const k = Math.sin(Math.min(1, w / 2.4) * Math.PI)
      rz = k * (2.1 + Math.sin(w * 13) * 0.28)
      rx = rx * (1 - k) - k * 0.35
    }
    a.rotation.x = THREE.MathUtils.lerp(a.rotation.x, rx, 0.25)
    a.rotation.z = THREE.MathUtils.lerp(a.rotation.z, rz, 0.25)
  })
  return (
    <group scale={[side, 1, 1]}>
      <group ref={arm} position={[0.36, 0.6, 0.02]}>
        <mesh geometry={g.sleeve} material={M.red} castShadow />
        <mesh geometry={g.cuff} material={M.fur} />
        <mesh geometry={g.mitt} material={M.mitt} />
      </group>
    </group>
  )
}

function SantaFigure() {
  const g = santaGeo()
  const root = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const pom = useRef<THREE.Group>(null)
  const eyes = useRef<THREE.Group[]>([])
  const buckleZ = coatR(0.315) * coatDisp(0.315, 0) + 0.038
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    // cười "ho ho": bụng nảy nhẹ
    const sinceWave = performance.now() / 1000 - wave.at
    const laugh = sinceWave >= 0 && sinceWave < 1.6 ? Math.abs(Math.sin(sinceWave * 14)) * 0.035 : 0
    root.current!.scale.set(1 + laugh * 0.5, 1 - laugh * 0.4 + Math.sin(t * 2) * 0.008, 1 + laugh * 0.5)
    head.current!.rotation.y = Math.sin(t * 0.6) * 0.35
    head.current!.rotation.z = Math.sin(t * 1.3) * 0.05
    head.current!.rotation.x = Math.sin(t * 4) * 0.025 - laugh
    pom.current!.rotation.x = Math.sin(t * 3.1) * 0.18
    pom.current!.rotation.z = Math.sin(t * 2.3) * 0.15
    const blink = t % 4.2 < 0.12 ? 0.1 : 1
    eyes.current.forEach((e) => (e.scale.y = blink))
  })
  return (
    <group position={[0, 0.8, 0.12]}>
      <group ref={root}>
        <mesh geometry={g.coat} material={M.red} castShadow />
        <mesh geometry={g.hem} material={M.fur} />
        <mesh geometry={g.trim} material={M.fur} />
        <mesh geometry={g.belt} material={M.belt} />
        <RoundedBox args={[0.17, 0.13, 0.04]} radius={0.015} smoothness={3} position={[0, 0.315, buckleZ]} material={M.gold} />
        <RoundedBox args={[0.09, 0.06, 0.02]} radius={0.008} smoothness={2} position={[0, 0.315, buckleZ + 0.012]} material={M.belt} />
        <SantaArm side={1} />
        <SantaArm side={-1} />
        {/* đầu */}
        <group ref={head} position={[0, 0.97, 0.03]}>
          <mesh material={M.skin}>
            <sphereGeometry args={[0.19, 40, 32]} />
          </mesh>
          <mesh geometry={g.hair} material={M.fur} />
          <mesh geometry={g.beard} material={M.fur} castShadow />
          {[-1, 1].map((s, i) => (
            <group key={s}>
              <mesh material={M.cheek} position={[s * 0.105, -0.035, 0.145]} scale={[1, 0.8, 0.6]}>
                <sphereGeometry args={[0.058, 20, 14]} />
              </mesh>
              <group
                position={[s * 0.066, 0.045, 0.172]}
                rotation-y={s * 0.35}
                ref={(e) => {
                  if (e) eyes.current[i] = e
                }}
              >
                <mesh material={M.eye} scale={[1, 1.25, 0.6]}>
                  <sphereGeometry args={[0.024, 16, 12]} />
                </mesh>
                <mesh material={M.catch} position={[-s * 0.005, 0.01, 0.014]}>
                  <sphereGeometry args={[0.0065, 8, 6]} />
                </mesh>
              </group>
              <mesh material={M.fur} position={[s * 0.072, 0.098, 0.158]} rotation={[0.2, 0, s * 1.35]}>
                <capsuleGeometry args={[0.022, 0.07, 6, 12]} />
              </mesh>
              <group scale={[s, 1, 1]}>
                <mesh geometry={g.mustache} material={M.fur} />
              </group>
            </group>
          ))}
          <mesh material={M.noseSkin} position={[0, -0.005, 0.192]}>
            <sphereGeometry args={[0.046, 24, 18]} />
          </mesh>
          {/* mũ */}
          <group rotation-x={-0.12}>
            <mesh geometry={g.hat} material={M.red} castShadow />
            <mesh material={M.fur} position-y={0.1} rotation-x={Math.PI / 2}>
              <torusGeometry args={[0.185, 0.062, 20, 56]} />
            </mesh>
            <group ref={pom} position={[0, 0.25, -0.33]}>
              <mesh material={M.fur} position-y={-0.045}>
                <sphereGeometry args={[0.068, 24, 18]} />
              </mesh>
            </group>
          </group>
        </group>
      </group>
      {/* bao quà phía sau */}
      <group position={[0, -0.02, -0.82]} rotation-x={-0.18}>
        <mesh geometry={g.sack} material={M.sack} castShadow />
        <mesh material={M.gold} position-y={0.745} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.105, 0.024, 12, 40]} />
        </mesh>
      </group>
    </group>
  )
}

// ============================================================== XE TRƯỢT =====
/** Biên dạng hông xe: mũi cuộn xoắn phía trước, lưng ghế cuộn phía sau */
const sleighShape = once(() => {
  const s = new THREE.Shape()
  s.moveTo(-1.45, 0.3)
  s.lineTo(0.85, 0.3)
  s.bezierCurveTo(1.35, 0.3, 1.62, 0.62, 1.48, 0.98)
  s.bezierCurveTo(1.4, 1.22, 1.1, 1.22, 1.1, 1.0)
  s.bezierCurveTo(1.1, 0.86, 1.02, 0.76, 0.92, 0.75)
  s.lineTo(-0.95, 0.75)
  s.bezierCurveTo(-1.08, 0.75, -1.12, 1.05, -1.18, 1.32)
  s.bezierCurveTo(-1.25, 1.62, -1.62, 1.66, -1.68, 1.42)
  s.bezierCurveTo(-1.72, 1.15, -1.42, 0.95, -1.45, 0.3)
  return s
})

const SIDE = 0.55 + 0.09 // nửa bề rộng + độ dày vát

const sleighGeo = once(() => {
  const shape = sleighShape()
  const body = new THREE.ExtrudeGeometry(shape, {
    depth: 1.1,
    curveSegments: 48,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.07,
    bevelSegments: 6,
  })
  body.translate(0, 0, -0.55)
  body.rotateY(-Math.PI / 2) // trục X của shape → trục Z (hướng bay)

  // viền vàng chạy theo đường cong hông xe (2 bên)
  const outline = shape.getSpacedPoints(220)
  const trims = [-1, 1].map((sx) => {
    const pts = outline.map((p) => new THREE.Vector3(sx * (SIDE - 0.015), p.y, p.x))
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'centripetal'), 360, 0.032, 10, true)
  })
  // hoa văn xoắn ốc vàng trên hông xe
  const spiral = (cx: number, cy: number, r0: number, turns: number, sx: number, dirSign = 1) => {
    const pts: THREE.Vector3[] = []
    const n = 60
    for (let i = 0; i <= n; i++) {
      const k = i / n
      const a = dirSign * k * turns * Math.PI * 2
      const r = r0 * (1 - k * 0.82)
      pts.push(new THREE.Vector3(sx * (SIDE + 0.005), cy + Math.sin(a) * r, cx + Math.cos(a) * r))
    }
    return sweep(
      pts.map((p) => p.toArray() as THREE.Vector3Tuple),
      { radial: 10, tubular: 90, caps: [0.03, 0.06], rx: keys([[0, 0.022], [1, 0.012]]) },
    )
  }
  const scrolls = merge(
    [-1, 1].flatMap((sx) => [spiral(1.12, 0.58, 0.2, 1.5, sx), spiral(-1.38, 1.22, 0.17, 1.4, sx, -1), spiral(-0.25, 0.52, 0.13, 1.2, sx), spiral(0.35, 0.52, 0.13, 1.2, sx, -1)]),
  )
  // càng trượt: cong vút, cuộn tròn phía trước
  const runner = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      [
        [0, 0.34, -1.6],
        [0, 0.07, -1.38],
        [0, 0, -0.95],
        [0, 0, 1.15],
        [0, 0.12, 1.62],
        [0, 0.42, 1.92],
        [0, 0.72, 1.86],
        [0, 0.8, 1.64],
        [0, 0.68, 1.54],
        [0, 0.6, 1.62],
      ].map((p) => new THREE.Vector3(...(p as THREE.Vector3Tuple))),
      false,
      'centripetal',
    ),
    200,
    0.045,
    14,
    false,
  )
  // thanh chống uốn chữ S
  const struts = merge(
    [-1.0, 0.05, 1.0].map((z) =>
      sweep(
        [
          [0, 0, z],
          [0, 0.1, z + 0.09],
          [0, 0.2, z - 0.06],
          [0, 0.34, z],
        ],
        { radial: 10, tubular: 24, caps: [0, 0], rx: keys([[0, 0.034], [0.5, 0.024], [1, 0.034]]) },
      ),
    ),
  )
  return { body, trims, scrolls, runner, struts }
})

const DEER: { pos: THREE.Vector3Tuple; phase: number; rudolph?: boolean }[] = [
  { pos: [-0.38, 0.78, 2.75], phase: 0 },
  { pos: [0.38, 0.78, 2.75], phase: 0.7 },
  { pos: [-0.38, 0.88, 4.35], phase: 1.5 },
  { pos: [0.38, 0.88, 4.35], phase: 2.2 },
  { pos: [0, 0.98, 5.95], phase: 3.0, rudolph: true },
]

type LineRef = { geometry: { setPositions: (a: ArrayLike<number>) => void } }

/** Dây cương mềm, võng xuống và đung đưa theo nhịp chạy */
function Reins() {
  const lines = useRef<(LineRef | null)[]>([])
  const curve = useMemo(() => new THREE.CatmullRomCurve3([], false, 'centripetal'), [])
  const flat = useMemo(() => new Float32Array(41 * 3), [])
  const anchors = useMemo(() => Array.from({ length: 8 }, () => new THREE.Vector3()), [])
  const tmp = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ;[-1, 1].forEach((s, li) => {
      const line = lines.current[li]
      if (!line) return
      const hand = anchors[0].set(s * 0.33, 1.2 + Math.sin(t * 4 + (s > 0 ? 0 : 0.6)) * 0.03, 0.6)
      const d1 = DEER[s < 0 ? 0 : 1]
      const d2 = DEER[s < 0 ? 2 : 3]
      const d3 = DEER[4]
      const bob = (d: (typeof DEER)[number]) => Math.sin(t * 8.5 + d.phase) * 0.045
      const a1 = anchors[2].set(d1.pos[0] * 0.75, d1.pos[1] + 0.1 + bob(d1), d1.pos[2] + 0.12)
      const a2 = anchors[4].set(d2.pos[0] * 0.75, d2.pos[1] + 0.1 + bob(d2), d2.pos[2] + 0.12)
      const a3 = anchors[6].set(s * 0.06, d3.pos[1] + 0.12 + bob(d3), d3.pos[2] + 0.12)
      const sag = (a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3, k: number) =>
        out.copy(a).lerp(b, 0.5).add(tmp.set(0, -0.12 - Math.sin(t * 3 + k) * 0.04, 0))
      sag(hand, a1, anchors[1], 0)
      sag(a1, a2, anchors[3], 1)
      sag(a2, a3, anchors[5], 2)
      curve.points = anchors.slice(0, 7)
      for (let i = 0; i <= 40; i++) {
        curve.getPoint(i / 40, tmp)
        flat.set([tmp.x, tmp.y, tmp.z], i * 3)
      }
      line.geometry.setPositions(flat)
    })
  })
  const init = useMemo(() => Array.from({ length: 41 }, (_, i) => [0, 1, i * 0.15] as THREE.Vector3Tuple), [])
  return (
    <>
      {[0, 1].map((i) => (
        <Line
          key={i}
          ref={(l) => {
            lines.current[i] = l as unknown as LineRef | null
          }}
          points={init}
          color="#e7b85a"
          lineWidth={1.6}
        />
      ))}
    </>
  )
}

function ProceduralSleigh() {
  const g = sleighGeo()
  const rock = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    rock.current!.rotation.z = Math.sin(t * 1.3) * 0.025
    rock.current!.rotation.x = Math.sin(t * 1.7) * 0.018
  })
  return (
    <group>
      <group ref={rock}>
        <mesh geometry={g.body} material={M.sleigh} castShadow />
        {g.trims.map((tg, i) => (
          <mesh key={i} geometry={tg} material={M.gold} />
        ))}
        <mesh geometry={g.scrolls} material={M.gold} />
        {[-0.52, 0.52].map((x) => (
          <group key={x} position-x={x}>
            <mesh geometry={g.runner} material={M.gold} castShadow />
            <mesh geometry={g.struts} material={M.gold} />
          </group>
        ))}
        {/* đệm ghế nhung */}
        <RoundedBox args={[1.08, 0.12, 1.75]} radius={0.05} smoothness={4} position={[0, 0.79, 0]} material={M.cushion} />
        <SantaFigure />
      </group>
      {DEER.map((d, i) => (
        <Reindeer key={i} position={d.pos} phase={d.phase} rudolph={d.rudolph} />
      ))}
      <Reins />
    </group>
  )
}

function GlbSleigh() {
  const { scene } = useGLTF(OPTIONAL_GLB)
  const fitted = useMemo(() => {
    const c = scene.clone(true)
    const box = new THREE.Box3().setFromObject(c)
    const size = box.getSize(new THREE.Vector3())
    const k = 6 / Math.max(size.x, size.y, size.z) // chuẩn hoá ~6 đơn vị
    c.scale.setScalar(k)
    c.position.sub(box.getCenter(new THREE.Vector3()).multiplyScalar(k))
    return c
  }, [scene])
  return <primitive object={fitted} />
}

/** Kiểm tra file tuỳ chọn có tồn tại không (HEAD request) */
function useAssetExists(url: string) {
  const [exists, setExists] = useState(false)
  useEffect(() => {
    let alive = true
    fetch(url, { method: 'HEAD' })
      .then((r) => alive && setExists(r.ok && !(r.headers.get('content-type') ?? '').includes('text/html')))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [url])
  return exists
}

// ------------------------------------------------------------ vệt bụi phép ----
const TRAIL_N = 700
const trailVertex = /* glsl */ `
  attribute float aLife;
  attribute float aSize;
  uniform float uPixelRatio;
  varying float vLife;
  void main() {
    vLife = aLife;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * aLife * uPixelRatio * (120.0 / -mv.z);
  }
`
const trailFragment = /* glsl */ `
  varying float vLife;
  void main() {
    if (vLife <= 0.0) discard;
    float d = length(gl_PointCoord - 0.5);
    float a = (1.0 - smoothstep(0.0, 0.5, d)) * vLife;
    vec3 col = mix(vec3(1.0, 0.55, 0.15), vec3(1.0, 0.95, 0.75), vLife) * 3.0;
    gl_FragColor = vec4(col * a, a);
  }
`

function MagicTrail({ source }: { source: React.RefObject<THREE.Group | null> }) {
  const dpr = useThree((s) => s.viewport.dpr)
  const { geometry, material, data } = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(TRAIL_N * 3)
    const life = new Float32Array(TRAIL_N)
    const size = new Float32Array(TRAIL_N)
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aLife', new THREE.BufferAttribute(life, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    const mat = new THREE.ShaderMaterial({
      vertexShader: trailVertex,
      fragmentShader: trailFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uPixelRatio: { value: 1 } },
    })
    return { geometry: g, material: mat, data: { pos, life, size, vel: new Float32Array(TRAIL_N * 3), cursor: 0 } }
  }, [])

  const emitPoint = useMemo(() => new THREE.Vector3(), [])
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    material.uniforms.uPixelRatio.value = dpr
    const src = source.current
    if (src) {
      for (let k = 0; k < 7; k++) {
        const i = data.cursor
        data.cursor = (data.cursor + 1) % TRAIL_N
        emitPoint.set((Math.random() - 0.5) * 1.2, 0.1 + Math.random() * 0.5, -1.3 - Math.random() * 0.4)
        src.localToWorld(emitPoint)
        data.pos.set([emitPoint.x, emitPoint.y, emitPoint.z], i * 3)
        data.vel.set([(Math.random() - 0.5) * 0.8, -0.4 - Math.random() * 0.8, (Math.random() - 0.5) * 0.8], i * 3)
        data.life[i] = 1
        data.size[i] = 0.6 + Math.random() * 1.4
      }
    }
    for (let i = 0; i < TRAIL_N; i++) {
      if (data.life[i] <= 0) continue
      data.life[i] = Math.max(0, data.life[i] - dt * 0.55)
      data.pos[i * 3] += data.vel[i * 3] * dt
      data.pos[i * 3 + 1] += data.vel[i * 3 + 1] * dt
      data.pos[i * 3 + 2] += data.vel[i * 3 + 2] * dt
    }
    geometry.attributes.position.needsUpdate = true
    geometry.attributes.aLife.needsUpdate = true
    geometry.attributes.aSize.needsUpdate = true
  })
  return <points geometry={geometry} material={material} frustumCulled={false} />
}

// ----------------------------------------------------------------- Santa -----
export default function Santa() {
  const group = useRef<THREE.Group>(null)
  const dist = useRef(0)
  const lastChapter = useRef(-1)
  const hasGlb = useAssetExists(OPTIONAL_GLB)
  const tangent = useMemo(() => new THREE.Vector3(), [])
  const prevTangent = useMemo(() => new THREE.Vector3(), [])
  const look = useMemo(() => new THREE.Vector3(), [])
  const bank = useRef(0)
  const { bubble, say } = useBubble()
  const lastDrop = useRef(0)

  const dropGifts = () => {
    const now = performance.now()
    if (now - lastDrop.current < 1500) return
    lastDrop.current = now
    audio?.hoho()
    wave.at = now / 1000
    say('Ho ho ho! 🎅🎁', 2200)
    presentDropBus.emit(santaWorld.clone())
    burstBus.emit({ pos: santaWorld.clone(), kind: 'sparkle', color: '#ffd36b', count: 70, speed: 5 })
  }
  // tự thả quà giữa chương Santa
  const cued = useRef(-1)

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const st = useStore.getState()
    // vào chương Santa → đặt lại vị trí để xe bay ngang mặt trăng đúng lúc
    if (st.phase === 'story' && st.chapter === SANTA_CHAPTER && lastChapter.current !== SANTA_CHAPTER) dist.current = 0
    lastChapter.current = st.phase === 'story' ? st.chapter : -1

    dist.current = (dist.current + SPEED * dt) % PATH_LEN
    const u = dist.current / PATH_LEN
    const g = group.current!
    PATH.getPointAt(u, g.position)
    prevTangent.copy(tangent)
    PATH.getTangentAt(u, tangent)
    look.copy(g.position).add(tangent)
    g.lookAt(look)
    // nghiêng khi vào cua
    const turn = prevTangent.lengthSq() ? prevTangent.clone().cross(tangent).y / Math.max(dt, 1e-3) : 0
    bank.current = THREE.MathUtils.damp(bank.current, THREE.MathUtils.clamp(-turn * 2.5, -0.6, 0.6), 3, dt)
    g.rotateZ(bank.current)
    g.position.y += Math.sin(performance.now() / 600) * 0.4
    santaWorld.copy(g.position)
    if (st.phase === 'story' && st.chapter === SANTA_CHAPTER && cued.current !== st.chapterStartedAt && performance.now() / 1000 - st.chapterStartedAt > 4.5) {
      cued.current = st.chapterStartedAt
      dropGifts()
    }
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!canInteract(e.delta)) return
    dropGifts()
  }

  return (
    <>
      <group ref={group} scale={SCALE}>
        {hasGlb ? (
          <Suspense fallback={<ProceduralSleigh />}>
            <GlbSleigh />
          </Suspense>
        ) : (
          <ProceduralSleigh />
        )}
        {/* vùng chạm lớn vô hình để dễ bấm vào xe đang bay */}
        <mesh position-z={2.8} onClick={onClick} {...hoverProps}>
          <sphereGeometry args={[3.6, 12, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
        <SpeechBubble bubble={bubble} y={2.6} />
      </group>
      <MagicTrail source={group} />
    </>
  )
}
