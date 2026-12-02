'use client'
import { Environment, PerformanceMonitor, Preload, SoftShadows } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Suspense, useState } from 'react'
import * as THREE from 'three'
import { GroundMist, TimeTicker } from './Atmosphere'
import ChristmasTree from './ChristmasTree'
import Bursts from './cute/Bursts'
import Penguins from './cute/Penguins'
import PresentDrops from './cute/PresentDrops'
import Snowballs from './cute/Snowballs'
import Snowman from './cute/Snowman'
import { CameraRig, Director, ExploreControls } from './CameraRig'
import Effects from './Effects'
import Fireworks from './Fireworks'
import Gifts from './Gifts'
import Ground from './Ground'
import MerryText from './MerryText'
import Santa from './Santa'
import Sky from './Sky'
import Snow from './Snow'
import Village from './Village'

// ?pdb=1: giữ bộ đệm vẽ (chỉ dùng khi chụp màn hình tự động / debug)
const PRESERVE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('pdb') === '1'

const FX = typeof window === 'undefined' || new URLSearchParams(window.location.search).get('fx') !== '0'

export default function Scene() {
  const [dpr, setDpr] = useState(1.5)
  const [quality, setQuality] = useState<'high' | 'low'>('high')

  return (
    <Canvas
      shadows="percentage"
      flat
      dpr={dpr}
      camera={{ fov: 45, near: 0.1, far: 500 }}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: PRESERVE }}
      onCreated={({ gl, scene }) => {
        gl.outputColorSpace = THREE.SRGBColorSpace
        if (PRESERVE) Object.assign(window, { __gl: gl, __scene: scene })
      }}
    >
      <PerformanceMonitor
        onDecline={() => {
          setDpr(1)
          setQuality('low')
        }}
        onIncline={() => setDpr(Math.min(2, window.devicePixelRatio))}
      />
      <color attach="background" args={['#03040d']} />
      <fogExp2 attach="fog" args={['#0b1030', 0.011]} />

      <SoftShadows size={22} samples={quality === 'high' ? 14 : 8} focus={0.7} />
      <TimeTicker />
      <Suspense fallback={null}>
        <Environment files="/hdri/moonlit_golf_1k.hdr" environmentIntensity={0.45} />
        <Sky />
        <Ground />
        <Village />
        <ChristmasTree />
        <Gifts />
        <Snowman />
        <Penguins />
        <Snowballs />
        <PresentDrops />
        <Bursts />
        <GroundMist />
        <Santa />
        <MerryText />
        <Fireworks />
        <Snow count={quality === 'high' ? 7000 : 3500} />
        {FX && <Effects quality={quality} />}
        <Preload all />
      </Suspense>

      <CameraRig />
      <Director />
      <ExploreControls />
    </Canvas>
  )
}
