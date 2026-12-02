'use client'
import { Billboard, Stars } from '@react-three/drei'
import { ThreeEvent, useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { LAYOUT } from '@/lib/chapters'
import { fireworkBus } from '@/lib/bus'
import { useStore } from '@/lib/store'

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`
const skyFragment = /* glsl */ `
  uniform float uTime;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 zenith  = vec3(0.004, 0.006, 0.03);
    vec3 mid     = vec3(0.02, 0.03, 0.11);
    vec3 horizon = vec3(0.09, 0.07, 0.2);
    vec3 col = mix(horizon, mid, smoothstep(-0.05, 0.25, h));
    col = mix(col, zenith, smoothstep(0.25, 0.9, h));

    // cực quang mờ phía chân trời phía sau ngôi làng
    float wave = 0.32 + 0.07 * sin(d.x * 4.0 + d.z * 2.0 + uTime * 0.08);
    float bx = (h - wave) * 8.0;
    float band = exp(-bx * bx);
    float rays = 0.55 + 0.45 * sin(d.x * 22.0 + uTime * 0.25 + sin(d.x * 5.0 + uTime * 0.1) * 3.0);
    float side = 1.0 - smoothstep(-0.7, 0.3, d.z);
    col += vec3(0.05, 0.75, 0.5) * band * rays * side * 0.16;
    col += vec3(0.5, 0.2, 0.8) * exp(-((h - wave - 0.12) * 7.0) * ((h - wave - 0.12) * 7.0)) * side * 0.05;

    gl_FragColor = vec4(col, 1.0);
  }
`

const haloFragment = /* glsl */ `
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = pow(max(1.0 - d, 0.0), 2.6);
    gl_FragColor = vec4(vec3(0.75, 0.82, 1.0) * a * 1.4, a);
  }
`
const uvVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`

export default function Sky() {
  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uTime: { value: 0 } },
      }),
    [],
  )
  const haloMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: uvVertex,
        fragmentShader: haloFragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )

  useFrame((_, dt) => {
    skyMat.uniforms.uTime.value += dt
  })

  // Chạm vào bầu trời (chế độ khám phá) → bắn pháo hoa về hướng đó
  const onSkyClick = (e: ThreeEvent<MouseEvent>) => {
    if (useStore.getState().phase !== 'explore' || e.delta > 6) return
    const dir = e.ray.direction.clone()
    const target = e.ray.origin.clone().add(dir.multiplyScalar(48))
    target.y = THREE.MathUtils.clamp(target.y, 14, 34)
    fireworkBus.launch(target)
  }

  const moonDir = new THREE.Vector3(...LAYOUT.moon).normalize()

  return (
    <group>
      <mesh material={skyMat} onClick={onSkyClick} renderOrder={-10}>
        <sphereGeometry args={[190, 48, 24]} />
      </mesh>

      <Stars radius={150} depth={30} count={5000} factor={5} saturation={0.15} fade speed={0.6} />

      {/* Mặt trăng — màu HDR > 1 để bloom phát sáng */}
      <group position={LAYOUT.moon}>
        <mesh>
          <sphereGeometry args={[6, 48, 48]} />
          <meshBasicMaterial color={[2.4, 2.35, 2.1]} fog={false} toneMapped={false} />
        </mesh>
        <Billboard>
          <mesh material={haloMat}>
            <planeGeometry args={[60, 60]} />
          </mesh>
        </Billboard>
      </group>

      {/* Ánh trăng: nguồn sáng chính, đổ bóng */}
      <directionalLight
        position={moonDir.clone().multiplyScalar(40).toArray()}
        intensity={1.1}
        color="#a9bcff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-near={1}
        shadow-camera-far={100}
      />
      <hemisphereLight args={['#3a4a8a', '#0d0d1a', 0.35]} />
    </group>
  )
}
