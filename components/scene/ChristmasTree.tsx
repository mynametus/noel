'use client'
import { Sparkles } from '@react-three/drei'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { audio } from '@/lib/audio'
import { burstBus } from '@/lib/bus'
import { TREE_CHAPTER } from '@/lib/chapters'
import { buildFir, firRadius } from '@/lib/fir'
import { enhance } from '@/lib/materials'
import { chapterTime, useStore } from '@/lib/store'
import { rng } from '@/lib/terrain'
import { canInteract, hoverProps } from './cute/helpers'

export const TREE = {
  height: 9.6,
  baseRadius: 3.3,
  crownStart: 0.9,
}
export const TREE_TOP = TREE.height
const radiusAt = (y: number) => firRadius(TREE, y)

function makeStarGeometry() {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.78 : 0.33
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.07, bevelSegments: 4 })
  g.center()
  return g
}

const CLASSIC = ['#ffcf6b', '#ff4d5e', '#6bd6ff', '#7dff9a', '#ffffff', '#ff9a3d'].map((c) => new THREE.Color(c))
const ORN = [
  { color: '#a3102a', metal: 0.9, rough: 0.2 },
  { color: '#d9ab4c', metal: 1, rough: 0.22 },
  { color: '#c9d3e6', metal: 1, rough: 0.18 },
  { color: '#173a8a', metal: 0.85, rough: 0.2 },
  { color: '#7a1238', metal: 0.4, rough: 0.55 }, // quả châu nhung mờ
  { color: '#f2f2f2', metal: 0.1, rough: 0.3 }, // trắng sứ
]
const ICE_A = new THREE.Color('#5fbfff')
const ICE_B = new THREE.Color('#ffffff')
const CANDY_A = new THREE.Color('#ff2238')
const CANDY_B = new THREE.Color('#fff6f0')

export default function ChristmasTree() {
  const foliage = useMemo(
    () =>
      buildFir({
        ...TREE,
        whorls: 34,
        branches: [13, 5],
        tuftSpacing: 0.2,
        tuftScale: 1.15,
        sideTufts: true,
        trunkRadius: 0.32,
        seed: 11,
        inner: '#06200f',
        outer: '#2c6a3a',
      }),
    [],
  )
  const foliageMat = useMemo(
    () =>
      enhance(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.6 }), {
        snow: 0.55,
        wind: 0.0012,
        sparkle: 0.8,
      }),
    [],
  )
  const starGeo = useMemo(makeStarGeometry, [])

  // --- đèn nháy xoắn ốc
  const LIGHTS = 380
  const lights = useMemo(() => {
    const rand = rng(99)
    return Array.from({ length: LIGHTS }, (_, i) => {
      const s = i / LIGHTS
      const y = 1.2 + s * (TREE_TOP - 1.7)
      const a = s * Math.PI * 2 * 9 + rand() * 0.15
      const r = radiusAt(y) * 0.9
      return {
        s,
        pos: new THREE.Vector3(Math.cos(a) * r, y - 0.12, Math.sin(a) * r),
        color: CLASSIC[i % CLASSIC.length],
        speed: 1.5 + rand() * 3,
        phase: rand() * Math.PI * 2,
      }
    })
  }, [])
  const lightsRef = useRef<THREE.InstancedMesh>(null)

  // --- quả châu: 6 loại vật liệu khác nhau (kim loại, nhung, sứ)
  const ornaments = useMemo(() => {
    const rand = rng(5)
    const groups: THREE.Matrix4[][] = ORN.map(() => [])
    for (let i = 0; i < 110; i++) {
      const y = 1.5 + rand() * (TREE_TOP - 2.9)
      const a = i * 2.39996
      const r = radiusAt(y) * 0.86
      const s = 0.1 + rand() * 0.1
      groups[i % ORN.length].push(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, y - 0.25, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(s, s, s)))
    }
    return groups
  }, [])
  const ornRefs = useRef<(THREE.InstancedMesh | null)[]>([])

  // --- dây kim tuyến
  const garland = useMemo(() => {
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 260; i++) {
      const s = i / 260
      const y = 1.5 + s * (TREE_TOP - 2.6)
      const a = -s * Math.PI * 2 * 4.5 + 1
      const r = radiusAt(y) * 0.88
      pts.push(new THREE.Vector3(Math.cos(a) * r, y - 0.2 - 0.12 * Math.abs(Math.sin(s * 60)), Math.sin(a) * r))
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 1000, 0.03, 6, false)
  }, [])

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    lights.forEach((l, i) => {
      m.makeTranslation(l.pos.x, l.pos.y, l.pos.z)
      lightsRef.current!.setMatrixAt(i, m)
      lightsRef.current!.setColorAt(i, new THREE.Color(0, 0, 0))
    })
    lightsRef.current!.instanceMatrix.needsUpdate = true
    ornaments.forEach((list, k) => {
      const mesh = ornRefs.current[k]!
      list.forEach((mat, i) => mesh.setMatrixAt(i, mat))
      mesh.instanceMatrix.needsUpdate = true
    })
  }, [lights, ornaments])

  // --- hoạt cảnh
  const lit = useRef(0)
  const shake = useRef(0)
  const root = useRef<THREE.Group>(null)
  const starRef = useRef<THREE.Mesh>(null)
  const starMat = useRef<THREE.MeshStandardMaterial>(null)
  const warmLight = useRef<THREE.PointLight>(null)
  const starLight = useRef<THREE.PointLight>(null)
  const sparkRef = useRef<THREE.Group>(null)
  const tmp = useMemo(() => new THREE.Color(), [])

  useFrame(({ clock }, dt) => {
    const st = useStore.getState()
    let target = 0
    if (st.phase === 'explore' || (st.phase === 'story' && st.chapter > TREE_CHAPTER)) target = 1
    else if (st.phase === 'story' && st.chapter === TREE_CHAPTER) target = THREE.MathUtils.clamp((chapterTime() - 0.8) / 5.5, 0, 1)
    lit.current = target > lit.current ? target : THREE.MathUtils.damp(lit.current, target, 2, dt)
    const L = lit.current
    const t = clock.elapsedTime
    const mode = st.treeMode

    const mesh = lightsRef.current!
    for (let i = 0; i < lights.length; i++) {
      const l = lights[i]
      const on = THREE.MathUtils.smoothstep(L * 1.08 - l.s, 0, 0.08)
      let k = 1
      switch (mode) {
        case 1: // cầu vồng chạy vòng
          tmp.setHSL((((l.s * 5 - t * 0.35) % 1) + 1) % 1, 1, 0.55)
          k = 3.2
          break
        case 2: // băng giá lấp lánh
          tmp.copy(ICE_A).lerp(ICE_B, 0.5 + 0.5 * Math.sin(l.s * 40 - t * 5))
          k = 2 + 2 * Math.max(0, Math.sin(t * l.speed * 1.5 + l.phase))
          break
        case 3: // kẹo gậy đỏ – trắng chạy
          tmp.copy((i + Math.floor(t * 7)) % 3 === 0 ? CANDY_B : CANDY_A)
          k = 3.4
          break
        default:
          tmp.copy(l.color)
          k = 1.6 + (0.55 + 0.45 * Math.sin(t * l.speed + l.phase)) * 3.2
      }
      tmp.multiplyScalar(on * k)
      mesh.setColorAt(i, tmp)
    }
    mesh.instanceColor!.needsUpdate = true

    const starOn = THREE.MathUtils.smoothstep(L, 0.85, 1)
    starRef.current!.rotation.y = t * 0.6
    starMat.current!.emissiveIntensity = 0.15 + starOn * (4 + Math.sin(t * 2.2) * 0.8)
    starLight.current!.intensity = starOn * 30
    warmLight.current!.intensity = L * 34
    sparkRef.current!.visible = starOn > 0.05

    // rung lắc khi được chạm
    shake.current = THREE.MathUtils.damp(shake.current, 0, 2.2, dt)
    root.current!.rotation.z = Math.sin(t * 26) * 0.03 * shake.current
    root.current!.rotation.x = Math.cos(t * 21) * 0.02 * shake.current
  })

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!canInteract(e.delta)) return
    useStore.getState().cycleTreeMode()
    shake.current = 1
    audio?.chime()
    burstBus.emit({ pos: new THREE.Vector3(0, TREE_TOP + 0.4, 0), kind: 'sparkle', color: '#ffe2a8', count: 60, speed: 4 })
  }

  return (
    <group ref={root} onClick={onClick} {...hoverProps}>
      {/* váy cây nhung đỏ + viền vàng */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.03} receiveShadow>
        <circleGeometry args={[3.0, 64]} />
        <meshPhysicalMaterial color="#5e0a17" roughness={0.75} sheen={1} sheenColor="#ff6b7d" sheenRoughness={0.4} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.04}>
        <torusGeometry args={[3.0, 0.06, 10, 128]} />
        <meshStandardMaterial color="#d6a542" metalness={1} roughness={0.25} />
      </mesh>

      {/* tán lá kim */}
      <mesh geometry={foliage} material={foliageMat} castShadow receiveShadow />

      {/* kim tuyến */}
      <mesh geometry={garland} castShadow>
        <meshStandardMaterial color="#e2b553" metalness={1} roughness={0.3} envMapIntensity={1.4} />
      </mesh>

      {/* quả châu */}
      {ORN.map((o, k) => (
        <instancedMesh
          key={k}
          ref={(m) => {
            ornRefs.current[k] = m
          }}
          args={[undefined, undefined, ornaments[k].length]}
          castShadow
        >
          <sphereGeometry args={[1, 24, 18]} />
          <meshPhysicalMaterial color={o.color} metalness={o.metal} roughness={o.rough} clearcoat={o.metal > 0.5 ? 1 : 0.3} clearcoatRoughness={0.25} envMapIntensity={1.7} sheen={o.metal < 0.5 ? 1 : 0} sheenColor="#ffffff" />
        </instancedMesh>
      ))}

      {/* bóng đèn (màu HDR → bloom) */}
      <instancedMesh ref={lightsRef} args={[undefined, undefined, LIGHTS]}>
        <sphereGeometry args={[0.05, 8, 6]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>

      {/* ngôi sao đỉnh */}
      <mesh ref={starRef} geometry={starGeo} position-y={TREE_TOP + 0.45}>
        <meshStandardMaterial ref={starMat} color="#ffd36b" emissive="#ffb12e" metalness={0.6} roughness={0.25} toneMapped={false} />
      </mesh>
      <pointLight ref={starLight} position-y={TREE_TOP + 0.5} color="#ffd18a" distance={18} decay={2} intensity={0} />
      <pointLight ref={warmLight} position={[0, 3.5, 0]} color="#ffb76b" distance={16} decay={2} intensity={0} />

      <group ref={sparkRef} visible={false}>
        <Sparkles count={90} scale={[7, 9.5, 7]} position-y={5} size={3.5} speed={0.35} color="#ffe2a8" opacity={0.9} />
      </group>
    </group>
  )
}
