'use client'
import { useTexture } from '@react-three/drei'
import { ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { throwBus } from '@/lib/bus'
import { LAYOUT } from '@/lib/chapters'
import { enhance } from '@/lib/materials'
import { rng, terrainHeight } from '@/lib/terrain'
import { canInteract } from './cute/helpers'

/** Mặt đất tuyết — texture CC0 "snow_02" (Poly Haven) + tinh thể băng lấp lánh + gò tuyết mềm */
export default function Ground() {
  const tex = useTexture({
    map: '/textures/snow/snow_02_diff_1k.jpg',
    normalMap: '/textures/snow/snow_02_nor_gl_1k.jpg',
    roughnessMap: '/textures/snow/snow_02_rough_1k.jpg',
  })

  useLayoutEffect(() => {
    Object.values(tex).forEach((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.repeat.set(28, 28)
      t.anisotropy = 8
    })
    tex.map.colorSpace = THREE.SRGBColorSpace
  }, [tex])

  const material = useMemo(
    () =>
      enhance(
        new THREE.MeshStandardMaterial({
          ...tex,
          color: '#e4ecff',
          roughness: 0.85,
          normalScale: new THREE.Vector2(0.6, 0.6),
          envMapIntensity: 0.7,
        }),
        { sparkle: 2.2 },
      ),
    [tex],
  )
  const moundMat = useMemo(() => enhance(new THREE.MeshStandardMaterial({ color: '#e6eeff', roughness: 0.9 }), { sparkle: 2 }), [])

  const geometry = useMemo(() => {
    const g = new THREE.CircleGeometry(160, 192, 0, Math.PI * 2)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) pos.setZ(i, terrainHeight(pos.getX(i), -pos.getY(i)))
    g.computeVertexNormals()
    return g
  }, [])

  const mounds = useMemo(() => {
    const rand = rng(7)
    const keepOut = [
      { p: LAYOUT.snowman, r: 2.4 },
      { p: LAYOUT.penguins, r: 3.2 },
    ]
    return Array.from({ length: 30 }, (_, i) => {
      const a = (i / 30) * Math.PI * 2 + rand() * 0.3
      const r = 6.5 + rand() * 9
      return {
        pos: [Math.cos(a) * r, -0.15, Math.sin(a) * r] as [number, number, number],
        scale: [1 + rand() * 1.8, 0.3 + rand() * 0.35, 1 + rand() * 1.6] as [number, number, number],
      }
    })
      .filter((m) => Math.abs(m.pos[0]) > 3.5 || m.pos[2] < 0) // chừa lối đi phía trước cây
      .filter((m) => keepOut.every((k) => Math.hypot(m.pos[0] - k.p[0], m.pos[2] - k.p[2]) > k.r + m.scale[0]))
  }, [])

  // Chạm mặt tuyết → ném bóng tuyết tới đó
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (!canInteract(e.delta)) return
    throwBus.emit(e.point.clone())
  }

  return (
    <group onClick={onClick}>
      <mesh geometry={geometry} material={material} rotation-x={-Math.PI / 2} receiveShadow />
      {mounds.map((m, i) => (
        <mesh key={i} position={m.pos} scale={m.scale} material={moundMat} receiveShadow castShadow>
          <sphereGeometry args={[1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
      ))}
      {/* lối đi tuyết đã dọn, lộ đá lát */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 11]} receiveShadow>
        <planeGeometry args={[3, 18]} />
        <meshStandardMaterial color="#6b6f82" roughness={0.6} transparent opacity={0.35} />
      </mesh>
    </group>
  )
}
