'use client'
import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'
import { globalUniforms } from '@/lib/materials'

/** Cập nhật đồng hồ dùng chung cho các shader tuỳ biến (gió, lấp lánh…) */
export function TimeTicker() {
  useFrame((_, dt) => {
    globalUniforms.uTime.value += Math.min(dt, 0.1)
  })
  return null
}

const mistVertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`
const mistFragment = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColor;
  varying vec3 vWorld;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
  void main() {
    vec2 p = vWorld.xz * 0.06 + vec2(uTime * 0.02, uTime * 0.012);
    float n = fbm(p + fbm(p * 1.7 - uTime * 0.01));
    float r = length(vWorld.xz);
    float fade = smoothstep(8.0, 18.0, r) * (1.0 - smoothstep(70.0, 110.0, r));
    float a = smoothstep(0.35, 0.85, n) * uOpacity * fade;
    gl_FragColor = vec4(uColor, a);
  }
`

/** Sương mù sát mặt đất, trôi chậm — tạo chiều sâu điện ảnh cho ngôi làng */
export function GroundMist() {
  const layers = useMemo(
    () =>
      [0.35, 0.9, 1.6].map(
        (y, i) =>
          [
            y,
            new THREE.ShaderMaterial({
              vertexShader: mistVertex,
              fragmentShader: mistFragment,
              transparent: true,
              depthWrite: false,
              uniforms: {
                uTime: globalUniforms.uTime,
                uOpacity: { value: 0.22 - i * 0.05 },
                uColor: { value: new THREE.Color('#9fb2e6') },
              },
            }),
          ] as const,
      ),
    [],
  )
  return (
    <>
      {layers.map(([y, mat], i) => (
        <mesh key={i} material={mat} rotation-x={-Math.PI / 2} position-y={y} raycast={() => null}>
          <planeGeometry args={[240, 240]} />
        </mesh>
      ))}
    </>
  )
}
