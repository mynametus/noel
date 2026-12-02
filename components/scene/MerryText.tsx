'use client'
import { Center, Float, Text3D } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { FINALE_CHAPTER, LAYOUT } from '@/lib/chapters'
import { chapterTime, useStore } from '@/lib/store'

const FONT = '/fonts/optimer_bold.typeface.json'

function newYear() {
  const d = new Date()
  return d.getMonth() >= 10 ? d.getFullYear() + 1 : d.getFullYear()
}

/** Chữ 3D kim loại vàng "Merry Christmas" xuất hiện ở finale */
export default function MerryText() {
  const group = useRef<THREE.Group>(null)
  const light = useRef<THREE.PointLight>(null)
  const p = useRef(0)
  const aspect = useThree((s) => s.size.width / s.size.height)
  const fit = Math.min(1, aspect / 1.35)

  useFrame((_, dt) => {
    const st = useStore.getState()
    const show =
      st.phase === 'explore' || (st.phase === 'story' && st.chapter === FINALE_CHAPTER && chapterTime() > 1.5)
    p.current = THREE.MathUtils.damp(p.current, show ? 1 : 0, show ? 1.4 : 4, dt)
    const k = p.current
    const g = group.current!
    g.visible = k > 0.005
    g.scale.setScalar((0.6 + 0.4 * k) * fit)
    g.position.set(LAYOUT.title[0], LAYOUT.title[1] - (1 - k) * 4, LAYOUT.title[2])
    g.rotation.x = (1 - k) * 0.6
    light.current!.intensity = k * 420
  })

  const gold = (
    <meshPhysicalMaterial
      color="#f1c86a"
      metalness={1}
      roughness={0.2}
      clearcoat={1}
      clearcoatRoughness={0.25}
      emissive="#ff9d2e"
      emissiveIntensity={0.55}
      envMapIntensity={2.2}
    />
  )

  return (
    <>
      <group ref={group} visible={false}>
        <Float speed={1.2} rotationIntensity={0.08} floatIntensity={0.6}>
          <Center position-y={1.2}>
            <Text3D font={FONT} size={2.3} height={0.5} curveSegments={10} bevelEnabled bevelThickness={0.08} bevelSize={0.05} bevelSegments={4} letterSpacing={0.04} castShadow>
              Merry Christmas
              {gold}
            </Text3D>
          </Center>
          <Center position-y={-1.4}>
            <Text3D font={FONT} size={0.9} height={0.22} curveSegments={8} bevelEnabled bevelThickness={0.04} bevelSize={0.025} bevelSegments={3} letterSpacing={0.08}>
              {`& Happy New Year ${newYear()}`}
              <meshPhysicalMaterial color="#e9eef8" metalness={0.9} roughness={0.25} clearcoat={1} clearcoatRoughness={0.25} envMapIntensity={2} emissive="#b3122e" emissiveIntensity={0.25} />
            </Text3D>
          </Center>
        </Float>
      </group>
      <pointLight ref={light} position={[LAYOUT.title[0], LAYOUT.title[1] + 1, LAYOUT.title[2] + 9]} color="#ffd9a0" distance={30} decay={2} intensity={0} />
    </>
  )
}
