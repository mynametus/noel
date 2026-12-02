'use client'
import { useEffect } from 'react'
import { fireworkBus, presentDropBus, santaWorld } from '@/lib/bus'
import { audio } from '@/lib/audio'
import { useStore } from '@/lib/store'

/**
 * Phím tắt:
 *  Space  bắn pháo hoa      M  bật/tắt âm thanh     →  chương tiếp theo
 *  R      xem lại           E  tự khám phá          T  đổi kiểu đèn cây
 *  G      ông Noel thả quà
 */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return
      const st = useStore.getState()
      if (st.phase === 'intro') return
      switch (e.key.toLowerCase()) {
        case ' ':
          e.preventDefault()
          fireworkBus.launch()
          break
        case 'm':
          st.setSound(!st.soundOn)
          break
        case 'arrowright':
          if (st.phase === 'story') st.next()
          break
        case 'r':
          st.replay()
          break
        case 'e':
          st.explore()
          break
        case 't':
          st.cycleTreeMode()
          audio?.chime()
          break
        case 'g':
          audio?.hoho()
          presentDropBus.emit(santaWorld.clone())
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
