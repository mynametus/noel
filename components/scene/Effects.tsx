'use client'
import { useFrame } from '@react-three/fiber'
import { Bloom, ChromaticAberration, DepthOfField, EffectComposer, N8AO, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, DepthOfFieldEffect, ShaderPass, ToneMappingMode } from 'postprocessing'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { CHAPTERS } from '@/lib/chapters'
import { useStore } from '@/lib/store'
import { rigTarget } from './CameraRig'

/** Lấy nét theo điểm camera đang nhìn; xoá phông mạnh ở các cảnh cận */
function useDynamicFocus() {
  const dof = useRef<DepthOfFieldEffect>(null)
  useFrame((_, dt) => {
    const e = dof.current
    if (!e) return
    const st = useStore.getState()
    const want = st.phase === 'story' ? (CHAPTERS[st.chapter].bokeh ?? 0) : 0
    e.bokehScale = THREE.MathUtils.damp(e.bokehScale, want, 2, dt)
    e.target = rigTarget
  })
  return dof
}

/**
 * Lọc điểm ảnh hỏng (NaN/Inf) và kẹp HDR trước bloom.
 * Chỉ một điểm NaN cũng bị mipmap blur của bloom lan ra toàn khung hình → màn hình đen.
 */
function useSanitizePass() {
  return useMemo(
    () =>
      new ShaderPass(
        new THREE.ShaderMaterial({
          name: 'SanitizeMaterial',
          uniforms: { inputBuffer: { value: null } },
          depthTest: false,
          depthWrite: false,
          vertexShader: `varying vec2 vUv;
            void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
          fragmentShader: `uniform sampler2D inputBuffer; varying vec2 vUv;
            void main(){
              vec4 c = texture2D(inputBuffer, vUv);
              // NaN: mọi phép so sánh đều sai → !(x < big) bắt cả NaN lẫn Inf
              bool bad = !(c.r < 1e4) || !(c.g < 1e4) || !(c.b < 1e4) || !(c.a < 1e4)
                      || !(c.r > -1e4) || !(c.g > -1e4) || !(c.b > -1e4);
              gl_FragColor = bad ? vec4(0.0, 0.0, 0.0, 1.0) : clamp(c, vec4(0.0), vec4(64.0, 64.0, 64.0, 1.0));
            }`,
        }),
      ),
    [],
  )
}

/**
 * Hậu kỳ điện ảnh:
 *  N8AO (ambient occlusion — bóng đổ tiếp xúc ở khe, gốc cây, chân nhân vật)
 *  → Depth of Field động → Bloom HDR → ACES → quang sai → vignette → film grain → SMAA
 */
export default function Effects({ quality = 'high' }: { quality?: 'high' | 'low' }) {
  const ca = useMemo(() => new THREE.Vector2(0.0005, 0.0007), [])
  const dof = useDynamicFocus()
  const high = quality === 'high'
  const sanitize = useSanitizePass()
  // cờ debug qua URL: ?ao=0 ?dof=0 ?bloom=0
  const flags = useMemo(() => {
    const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search)
    const on = (k: string) => q.get(k) !== '0'
    return { ao: on('ao'), dof: on('dof'), bloom: on('bloom'), ca: on('ca'), smaa: on('smaa'), noise: on('noise') }
  }, [])
  return (
    <EffectComposer multisampling={0}>
      {flags.ao ? <N8AO aoRadius={1.4} distanceFalloff={1.2} intensity={high ? 2.6 : 1.8} quality={high ? 'medium' : 'performance'} halfRes={!high} color="#05060f" /> : <></>}
      <primitive object={sanitize} />
      {flags.dof ? <DepthOfField ref={dof} worldFocusRange={6} bokehScale={0} resolutionScale={high ? 0.75 : 0.5} /> : <></>}
      <Bloom intensity={flags.bloom ? 1.15 : 0} mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} radius={0.78} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {flags.ca ? <ChromaticAberration offset={ca} radialModulation={false} modulationOffset={0} /> : <></>}
      <Vignette offset={0.22} darkness={0.78} />
      {flags.noise ? <Noise opacity={0.045} blendFunction={BlendFunction.SOFT_LIGHT} /> : <></>}
      {flags.smaa ? <SMAA /> : <></>}
    </EffectComposer>
  )
}
