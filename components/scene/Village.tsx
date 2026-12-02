'use client'
import { RoundedBox, useGLTF } from '@react-three/drei'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { audio } from '@/lib/audio'
import { burstBus } from '@/lib/bus'
import { buildFir } from '@/lib/fir'
import {
  enhance,
  shingleTexture,
  softSpriteTexture,
  stoneTexture,
  windowGlowTexture,
  woodPlankTexture,
} from '@/lib/materials'
import { rng, terrainHeight } from '@/lib/terrain'
import { canInteract, hoverProps } from './cute/helpers'

const LAMP_URL = '/models/street_lamp_01/street_lamp_01_1k.gltf'

// =============================================================== Rừng =====
const FOREST_VARIANTS = [
  { height: 7, baseRadius: 2.4, seed: 3 },
  { height: 8.5, baseRadius: 2.7, seed: 17 },
  { height: 6, baseRadius: 2.2, seed: 29 },
]

function Forest({ perVariant = 70 }) {
  const geos = useMemo(
    () =>
      FOREST_VARIANTS.map((v) =>
        buildFir({
          ...v,
          crownStart: 0.7,
          whorls: 13,
          branches: [8, 4],
          tuftSpacing: 0.45,
          tuftScale: 2.0,
          sideTufts: false,
          trunkRadius: 0.22,
          inner: '#071c12',
          outer: '#24543a',
        }),
      ),
    [],
  )
  const mat = useMemo(
    () =>
      enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.5 }), {
        snow: 0.95,
        wind: 0.0028,
        sparkle: 0.6,
      }),
    [],
  )
  const refs = useRef<(THREE.InstancedMesh | null)[]>([])

  useLayoutEffect(() => {
    const rand = rng(42)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const counts = [0, 0, 0]
    let guard = 0
    while (counts.some((c) => c < perVariant) && guard++ < 10000) {
      const a = rand() * Math.PI * 2
      const r = 24 + Math.pow(rand(), 0.8) * 66
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (z > 8 && Math.abs(x) < 26 && r < 52) continue // chừa đường bay camera
      const k = counts.findIndex((c) => c < perVariant)
      const s = 0.75 + rand() * 0.55 + (r > 55 ? 0.35 : 0)
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI * 2)
      m.compose(new THREE.Vector3(x, terrainHeight(x, z) - 0.15, z), q, new THREE.Vector3(s, s * (0.9 + rand() * 0.25), s))
      refs.current[k]!.setMatrixAt(counts[k]++, m)
    }
    refs.current.forEach((mesh) => {
      mesh!.instanceMatrix.needsUpdate = true
      mesh!.computeBoundingSphere()
    })
  }, [perVariant])

  return (
    <>
      {geos.map((g, i) => (
        <instancedMesh
          key={i}
          ref={(m) => {
            refs.current[i] = m
          }}
          args={[g, mat, perVariant]}
          receiveShadow
          frustumCulled={false}
        />
      ))}
    </>
  )
}

// =========================================================== Nhà gỗ =======
const W = 3.4
const D = 2.8
const H = 2.2
const OVER = 0.38 // mái đua
const RIDGE = 1.35 // chiều cao nóc
const halfSpan = W / 2 + OVER
const pitch = Math.atan2(RIDGE, halfSpan)
const slopeLen = Math.hypot(halfSpan, RIDGE)
/** mái hạ xuống để mép trong chạm đỉnh tường (không hở khe) */
const DROP = (RIDGE * OVER) / halfSpan
const EAVE_Y = H - DROP
const RIDGE_Y = H + RIDGE - DROP

/** Vật liệu nhà dùng chung (tạo một lần) */
function useCabinMaterials() {
  return useMemo(() => {
    const wood = woodPlankTexture()
    wood.repeat.set(1.5, 1)
    const shingle = shingleTexture()
    shingle.repeat.set(2.5, 2)
    const stone = stoneTexture()
    return {
      wall: new THREE.MeshStandardMaterial({ map: wood, bumpMap: wood, bumpScale: 2, roughness: 0.85 }),
      gable: new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85, color: '#c9b8a8' }),
      roof: new THREE.MeshStandardMaterial({ map: shingle, bumpMap: shingle, bumpScale: 3, roughness: 0.8 }),
      stone: new THREE.MeshStandardMaterial({ map: stone, bumpMap: stone, bumpScale: 4, roughness: 0.95 }),
      trim: new THREE.MeshStandardMaterial({ color: '#efe6da', roughness: 0.6 }),
      door: new THREE.MeshStandardMaterial({ map: wood, color: '#8a4a3a', roughness: 0.7 }),
      snow: enhance(new THREE.MeshStandardMaterial({ color: '#f3f7ff', roughness: 0.92 }), { sparkle: 1.3 }),
      glow: new THREE.MeshBasicMaterial({ map: windowGlowTexture(), color: new THREE.Color(2.4, 2.1, 1.8), toneMapped: false }),
      ice: new THREE.MeshPhysicalMaterial({ color: '#d8ecff', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.25, transparent: true, opacity: 0.82, envMapIntensity: 2.2 }),
      wreath: new THREE.MeshPhysicalMaterial({ color: '#16462a', roughness: 0.8, sheen: 1, sheenColor: '#5fae6f' }),
      bow: new THREE.MeshPhysicalMaterial({ color: '#b3122e', roughness: 0.4, sheen: 1, sheenColor: '#ff8090' }),
      gold: new THREE.MeshStandardMaterial({ color: '#e0b04f', metalness: 1, roughness: 0.25 }),
      wire: new THREE.MeshStandardMaterial({ color: '#0d1a12', roughness: 0.6 }),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.2, 1.2), toneMapped: false }),
      smoke: softSpriteTexture('rgba(210,215,230,0.9)', 'rgba(210,215,230,0)'),
      halo: softSpriteTexture('rgba(255,200,130,1)', 'rgba(255,140,40,0)'),
    }
  }, [])
}
type CabinMats = ReturnType<typeof useCabinMaterials>

function Window({ m, w = 0.66, h = 0.74 }: { m: CabinMats; w?: number; h?: number }) {
  const t = 0.07
  return (
    <group>
      <mesh material={m.glow}>
        <planeGeometry args={[w, h]} />
      </mesh>
      {/* khung + song cửa */}
      <mesh material={m.trim} position-y={h / 2 + t / 2} castShadow>
        <boxGeometry args={[w + t * 2, t, 0.09]} />
      </mesh>
      <mesh material={m.trim} position-y={-h / 2 - t / 2}>
        <boxGeometry args={[w + t * 2, t, 0.09]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={m.trim} position-x={s * (w / 2 + t / 2)}>
          <boxGeometry args={[t, h, 0.09]} />
        </mesh>
      ))}
      <mesh material={m.trim}>
        <boxGeometry args={[0.035, h, 0.05]} />
      </mesh>
      <mesh material={m.trim}>
        <boxGeometry args={[w, 0.035, 0.05]} />
      </mesh>
      {/* bậu cửa phủ tuyết */}
      <RoundedBox args={[w + 0.3, 0.09, 0.22]} radius={0.04} position={[0, -h / 2 - 0.1, 0.06]} material={m.snow} />
    </group>
  )
}

function Smoke({ tex, position }: { tex: THREE.Texture; position: THREE.Vector3Tuple }) {
  const N = 8
  const sprites = useRef<(THREE.Sprite | null)[]>([])
  const mats = useMemo(
    () => Array.from({ length: N }, () => new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 })),
    [tex],
  )
  useFrame(({ clock }) => {
    const T = clock.elapsedTime
    for (let i = 0; i < N; i++) {
      const s = sprites.current[i]
      if (!s) continue
      const t = (T * 0.16 + i / N) % 1
      s.position.set(Math.sin(t * 5 + i) * 0.25 + t * 1.4, t * 4.2, Math.cos(t * 4 + i) * 0.2)
      s.scale.setScalar(0.35 + t * 2.4)
      mats[i].opacity = 0.32 * (1 - t) * THREE.MathUtils.smoothstep(t, 0, 0.12)
      mats[i].rotation = t * 2 + i
    }
  })
  return (
    <group position={position}>
      {mats.map((mat, i) => (
        <sprite
          key={i}
          material={mat}
          ref={(s) => {
            sprites.current[i] = s
          }}
        />
      ))}
    </group>
  )
}

const BULB_COLORS = ['#ff3b4f', '#ffd36b', '#4fc3ff', '#5dff8a', '#ff9a3d'].map((c) => new THREE.Color(c))

/** Dây đèn võng theo hai mép mái hồi phía trước */
function RoofLights({ m, seed }: { m: CabinMats; seed: number }) {
  const N = 26
  const ref = useRef<THREE.InstancedMesh>(null)
  const { points, wire } = useMemo(() => {
    const z = D / 2 + OVER * 0.9
    const left = new THREE.Vector3(-halfSpan, EAVE_Y - 0.02, z)
    const top = new THREE.Vector3(0, RIDGE_Y + 0.05, z)
    const right = new THREE.Vector3(halfSpan, EAVE_Y - 0.02, z)
    const pts: THREE.Vector3[] = []
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1)
      const p = u < 0.5 ? left.clone().lerp(top, u * 2) : top.clone().lerp(right, (u - 0.5) * 2)
      const local = (u * 2) % 1
      p.y -= Math.sin(local * Math.PI * 3) ** 2 * 0.08 // võng giữa các móc
      pts.push(p)
    }
    const wire = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.012, 4, false)
    return { points: pts, wire }
  }, [])
  useLayoutEffect(() => {
    const mat = new THREE.Matrix4()
    points.forEach((p, i) => ref.current!.setMatrixAt(i, mat.makeTranslation(p.x, p.y - 0.05, p.z)))
    ref.current!.instanceMatrix.needsUpdate = true
  }, [points])
  const c = useMemo(() => new THREE.Color(), [])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < N; i++) {
      const on = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 0.9 + seed)
      c.copy(BULB_COLORS[(i + seed) % BULB_COLORS.length]).multiplyScalar(1.4 + on * 2.6)
      ref.current!.setColorAt(i, c)
    }
    ref.current!.instanceColor!.needsUpdate = true
  })
  return (
    <>
      <mesh geometry={wire} material={m.wire} />
      <instancedMesh ref={ref} args={[undefined, undefined, N]}>
        <sphereGeometry args={[0.045, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </>
  )
}

/** Cột băng dọc hai mép mái bên */
function Icicles({ m, seed }: { m: CabinMats; seed: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const N = 36
  useLayoutEffect(() => {
    const rand = rng(seed)
    const mat = new THREE.Matrix4()
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI)
    for (let i = 0; i < N; i++) {
      const side = i % 2 ? 1 : -1
      const z = -D / 2 - OVER + rand() * (D + OVER * 2)
      const len = 0.08 + Math.pow(rand(), 2) * 0.42
      mat.compose(new THREE.Vector3(side * (halfSpan - 0.04), EAVE_Y - 0.02 - len / 2, z), q, new THREE.Vector3(1, len / 0.3, 1))
      ref.current!.setMatrixAt(i, mat)
    }
    ref.current!.instanceMatrix.needsUpdate = true
  }, [seed])
  return (
    <instancedMesh ref={ref} args={[undefined, m.ice, N]} castShadow>
      <coneGeometry args={[0.035, 0.3, 6]} />
    </instancedMesh>
  )
}

function Cabin({
  m,
  position,
  rotation = 0,
  scale = 1,
  seed,
}: {
  m: CabinMats
  position: THREE.Vector3Tuple
  rotation?: number
  scale?: number
  seed: number
}) {
  const gable = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-W / 2, 0)
    s.lineTo(0, RIDGE - DROP)
    s.lineTo(W / 2, 0)
    s.closePath()
    return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false })
  }, [])
  const group = useRef<THREE.Group>(null)
  const bounce = useRef(0)
  useFrame((_, dt) => {
    bounce.current = THREE.MathUtils.damp(bounce.current, 0, 4, dt)
    const k = Math.sin(bounce.current * Math.PI * 4) * bounce.current * 0.06
    group.current!.scale.set(scale * (1 - k), scale * (1 + k), scale * (1 - k))
  })

  // Chạm vào nhà → nhà "nảy" nhẹ, ống khói phụt bụi lấp lánh
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!canInteract(e.delta)) return
    bounce.current = 1
    audio?.boing()
    const top = new THREE.Vector3(0.85, RIDGE_Y + 1.2, -0.3)
    group.current!.localToWorld(top)
    burstBus.emit({ pos: top, kind: 'sparkle', color: '#ffd9a0', count: 40, speed: 3 })
  }

  return (
    <group position={position} rotation-y={rotation}>
      <group ref={group} scale={scale} onClick={onClick} {...hoverProps}>
        {/* móng đá */}
        <mesh material={m.stone} position-y={0.17} castShadow receiveShadow>
          <boxGeometry args={[W + 0.16, 0.34, D + 0.16]} />
        </mesh>
        {/* tường gỗ */}
        <mesh material={m.wall} position-y={0.34 + (H - 0.34) / 2} castShadow receiveShadow>
          <boxGeometry args={[W, H - 0.34, D]} />
        </mesh>
        {/* hồi nhà */}
        {[1, -1].map((s) => (
          <mesh key={s} geometry={gable} material={m.gable} position={[0, H, s > 0 ? D / 2 - 0.12 : -D / 2]} castShadow />
        ))}
        {/* mái ngói + lớp tuyết bo tròn */}
        {[-1, 1].map((s) => (
          <group key={s} position={[(s * halfSpan) / 2, (EAVE_Y + RIDGE_Y) / 2 + 0.07, 0]} rotation-z={-s * pitch}>
            <mesh material={m.roof} castShadow receiveShadow>
              <boxGeometry args={[slopeLen + 0.05, 0.12, D + OVER * 2]} />
            </mesh>
            <RoundedBox args={[slopeLen + 0.12, 0.2, D + OVER * 2 + 0.08]} radius={0.09} smoothness={3} position-y={0.14} material={m.snow} castShadow />
          </group>
        ))}
        {/* ống khói đá + khói */}
        <mesh material={m.stone} position={[0.85, RIDGE_Y - 0.2, -0.3]} castShadow>
          <boxGeometry args={[0.46, 1.5, 0.46]} />
        </mesh>
        <RoundedBox args={[0.6, 0.14, 0.6]} radius={0.05} position={[0.85, RIDGE_Y - 0.2 + 0.8, -0.3]} material={m.snow} />
        <Smoke tex={m.smoke} position={[0.85, RIDGE_Y - 0.2 + 0.9, -0.3]} />

        {/* cửa sổ */}
        {[-0.98, 0.98].map((x) => (
          <group key={x} position={[x, 1.32, D / 2 + 0.03]}>
            <Window m={m} />
          </group>
        ))}
        <group position={[W / 2 + 0.03, 1.32, 0]} rotation-y={Math.PI / 2}>
          <Window m={m} w={0.8} />
        </group>
        <group position={[-W / 2 - 0.03, 1.32, 0]} rotation-y={-Math.PI / 2}>
          <Window m={m} w={0.8} />
        </group>

        {/* cửa ra vào + vòng nguyệt quế + đèn hiên */}
        <group position={[0, 0.34, D / 2 + 0.04]}>
          <mesh material={m.door} position-y={0.68} castShadow>
            <boxGeometry args={[0.74, 1.36, 0.06]} />
          </mesh>
          <mesh material={m.gold} position={[0.26, 0.66, 0.05]}>
            <sphereGeometry args={[0.035, 10, 10]} />
          </mesh>
          <mesh material={m.wreath} position={[0, 1.02, 0.07]}>
            <torusGeometry args={[0.17, 0.055, 10, 24]} />
          </mesh>
          <mesh material={m.bow} position={[0, 0.86, 0.1]} scale={[1.6, 0.8, 0.6]}>
            <sphereGeometry args={[0.045, 10, 8]} />
          </mesh>
          <mesh material={m.lamp} position={[0.6, 1.5, 0.12]}>
            <sphereGeometry args={[0.07, 12, 10]} />
          </mesh>
          <sprite position={[0.6, 1.5, 0.15]} scale={0.9}>
            <spriteMaterial map={m.halo} blending={THREE.AdditiveBlending} depthWrite={false} color={new THREE.Color(1.6, 1.1, 0.6)} toneMapped={false} />
          </sprite>
        </group>

        <RoofLights m={m} seed={seed} />
        <Icicles m={m} seed={seed * 7 + 1} />
      </group>
    </group>
  )
}

const CABINS = [
  { angle: 200, r: 15, scale: 1.0 },
  { angle: 228, r: 18, scale: 1.12 },
  { angle: 258, r: 16, scale: 0.95 },
  { angle: 285, r: 19, scale: 1.2 },
  { angle: 312, r: 15.5, scale: 1.0 },
  { angle: 340, r: 18, scale: 1.1 },
  { angle: 160, r: 19, scale: 1.05 },
  { angle: 20, r: 19, scale: 1.0 },
]

// ========================================================= Đèn đường ======
const LAMPS: THREE.Vector3Tuple[] = [
  [-2.8, 0, 7],
  [2.8, 0, 7],
  [-2.8, 0, 14],
  [2.8, 0, 14],
]

function StreetLamps({ halo }: { halo: THREE.Texture }) {
  const { scene } = useGLTF(LAMP_URL)
  const { top, center } = useMemo(() => {
    const box = new THREE.Box3().setFromObject(scene)
    return { top: box.max.y, center: box.getCenter(new THREE.Vector3()) }
  }, [scene])
  const clones = useMemo(
    () =>
      LAMPS.map(() => {
        const c = scene.clone(true)
        c.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) o.castShadow = true
        })
        return c
      }),
    [scene],
  )
  const lights = useRef<THREE.PointLight[]>([])
  useFrame(({ clock }) => {
    lights.current.forEach((l, i) => {
      if (l) l.intensity = 14 + Math.sin(clock.elapsedTime * 13 + i * 3) * 0.6 + Math.sin(clock.elapsedTime * 7.3 + i) * 0.5
    })
  })
  const bulbY = top - Math.min(0.55, top * 0.15)
  return (
    <>
      {LAMPS.map((p, i) => (
        <group key={i} position={p} rotation-y={p[0] > 0 ? Math.PI : 0}>
          <primitive object={clones[i]} />
          <sprite position={[center.x, bulbY, center.z]} scale={1.6}>
            <spriteMaterial map={halo} blending={THREE.AdditiveBlending} depthWrite={false} color={new THREE.Color(2.2, 1.6, 1)} toneMapped={false} />
          </sprite>
          {i < 2 && (
            <pointLight
              ref={(l) => {
                if (l) lights.current[i] = l
              }}
              position={[center.x, bulbY, center.z]}
              color="#ffb070"
              distance={12}
              decay={2}
              intensity={14}
            />
          )}
        </group>
      ))}
    </>
  )
}
useGLTF.preload(LAMP_URL)

export default function Village() {
  const m = useCabinMaterials()
  return (
    <group>
      <Forest />
      {CABINS.map((c, i) => {
        const a = THREE.MathUtils.degToRad(c.angle)
        const x = Math.cos(a) * c.r
        const z = Math.sin(a) * c.r
        return <Cabin key={i} m={m} seed={i} position={[x, terrainHeight(x, z) - 0.05, z]} rotation={Math.atan2(-x, -z)} scale={c.scale} />
      })}
      <StreetLamps halo={m.halo} />
    </group>
  )
}
