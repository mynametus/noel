import { create } from 'zustand'
import { CHAPTERS } from './chapters'

export type Phase = 'intro' | 'story' | 'explore'

export const GIFT_COUNT = 7
export const TREE_MODES = ['Cổ điển', 'Cầu vồng', 'Băng giá', 'Kẹo gậy'] as const

const now = () => performance.now() / 1000

interface State {
  phase: Phase
  chapter: number
  /** thời điểm (giây, performance.now) bắt đầu chương hiện tại */
  chapterStartedAt: number
  soundOn: boolean
  giftsOpen: boolean[]
  recipient: string | null
  /** kiểu đèn cây thông: 0 cổ điển, 1 cầu vồng, 2 băng giá, 3 kẹo gậy */
  treeMode: number

  start: () => void
  next: () => void
  goTo: (i: number) => void
  explore: () => void
  replay: () => void
  setSound: (on: boolean) => void
  setRecipient: (name: string | null) => void
  openGift: (i: number, open?: boolean) => void
  closeAllGifts: () => void
  cycleTreeMode: () => void
}

export const useStore = create<State>((set, get) => ({
  phase: 'intro',
  chapter: 0,
  chapterStartedAt: 0,
  soundOn: true,
  giftsOpen: Array(GIFT_COUNT).fill(false),
  recipient: null,
  treeMode: 0,

  start: () => set({ phase: 'story', chapter: 0, chapterStartedAt: now() }),
  next: () => {
    const { chapter } = get()
    if (chapter >= CHAPTERS.length - 1) set({ phase: 'explore' })
    else set({ chapter: chapter + 1, chapterStartedAt: now() })
  },
  goTo: (i) => set({ phase: 'story', chapter: i, chapterStartedAt: now() }),
  explore: () =>
    set({ phase: 'explore', chapter: CHAPTERS.length - 1, giftsOpen: Array(GIFT_COUNT).fill(true) }),
  replay: () =>
    set({
      phase: 'story',
      chapter: 0,
      chapterStartedAt: now(),
      giftsOpen: Array(GIFT_COUNT).fill(false),
    }),
  setSound: (soundOn) => set({ soundOn }),
  setRecipient: (recipient) => set({ recipient }),
  openGift: (i, open) =>
    set((s) => {
      const giftsOpen = [...s.giftsOpen]
      giftsOpen[i] = open ?? !giftsOpen[i]
      return { giftsOpen }
    }),
  closeAllGifts: () => set({ giftsOpen: Array(GIFT_COUNT).fill(false) }),
  cycleTreeMode: () => set((s) => ({ treeMode: (s.treeMode + 1) % TREE_MODES.length })),
}))

/** Thời gian (giây) đã trôi qua trong chương hiện tại — gọi trong useFrame, không gây re-render */
export function chapterTime() {
  return now() - useStore.getState().chapterStartedAt
}
