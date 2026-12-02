import { Vector3 } from 'three'

/** Vị trí thế giới của xe tuần lộc — Santa ghi, CameraRig đọc (không re-render) */
export const santaWorld = new Vector3(-60, 30, -60)

/** Event emitter tối giản, có kiểu */
function emitter<T>() {
  const ls = new Set<(v: T) => void>()
  return {
    emit(v: T) {
      ls.forEach((l) => l(v))
    },
    subscribe(l: (v: T) => void) {
      ls.add(l)
      return () => {
        ls.delete(l)
      }
    },
  }
}

const fireworks = emitter<Vector3 | undefined>()
/** Yêu cầu bắn pháo hoa (từ UI, phím tắt hoặc chạm bầu trời) */
export const fireworkBus = {
  launch: (target?: Vector3) => fireworks.emit(target),
  subscribe: fireworks.subscribe,
}

export interface BurstEvent {
  pos: Vector3
  color?: string
  count?: number
  speed?: number
  /** 'snow' = bụi tuyết rơi xuống, 'sparkle' = lấp lánh bay lên */
  kind?: 'snow' | 'sparkle'
}
/** Vụ nổ hạt nhỏ dễ thương (bóng tuyết vỡ, lấp lánh…) */
export const burstBus = emitter<BurstEvent>()

/** Bóng tuyết chạm đất tại vị trí — nhân vật lắng nghe để phản ứng */
export const snowballHitBus = emitter<Vector3>()

/** Ông già Noel thả quà tại vị trí */
export const presentDropBus = emitter<Vector3>()

/** Ném bóng tuyết tới điểm đích */
export const throwBus = emitter<Vector3>()

// Cửa sổ debug: cho phép kiểm thử tự động / console gọi các hiệu ứng (window.__noel.burst(...))
if (typeof window !== 'undefined') {
  ;(window as unknown as { __noel: unknown }).__noel = { fireworkBus, burstBus, snowballHitBus, presentDropBus, throwBus, Vector3 }
}
