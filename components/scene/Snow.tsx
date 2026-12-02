'use client'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import * as THREE from 'three'

const vertex = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec3 uBox;
  attribute float aSeed;
  attribute float aSpeed;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    p.y = mod(p.y - uTime * aSpeed, uBox.y);
    // gió + lắc lư
    p.x += sin(uTime * 0.6 + aSeed * 6.2831) * 0.9 + uTime * 0.35;
    p.z += cos(uTime * 0.45 + aSeed * 4.0) * 0.7;
    p.x = mod(p.x + uBox.x * 0.5, uBox.x) - uBox.x * 0.5;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(uSize * (0.45 + aSeed) * uPixelRatio * (30.0 / -mv.z), 48.0);
    vAlpha = smoothstep(0.0, 3.0, p.y) * (1.0 - smoothstep(uBox.y - 12.0, uBox.y, p.y));
  }
`

const fragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = (1.0 - smoothstep(0.05, 0.5, d)) * vAlpha * 0.85;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vec3(0.9, 0.94, 1.0), a);
  }
`

const DEFAULT_BOX: [number, number, number] = [130, 60, 130]

export default function Snow({ count = 7000, box = DEFAULT_BOX }: { count?: number; box?: [number, number, number] }) {
  const dpr = useThree((s) => s.viewport.dpr)

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    const speed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * box[0]
      pos[i * 3 + 1] = Math.random() * box[1]
      pos[i * 3 + 2] = (Math.random() - 0.5) * box[2]
      seed[i] = Math.random()
      speed[i] = 0.9 + Math.random() * 1.6
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    g.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1))
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, box[1] / 2, 0), 200)
    return g
  }, [count, box])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uSize: { value: 5 },
          uPixelRatio: { value: 1 },
          uBox: { value: new THREE.Vector3(...box) },
        },
      }),
    [box],
  )

  useFrame((_, dt) => {
    material.uniforms.uTime.value += Math.min(dt, 0.1)
    material.uniforms.uPixelRatio.value = dpr
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
