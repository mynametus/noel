export type Vec3 = [number, number, number]

export interface CameraShot {
  pos: Vec3
  target: Vec3
}

export interface Chapter {
  id: string
  kicker: string
  title: string
  subtitle: string
  /** thời lượng chương (giây) */
  duration: number
  /** camera dolly chậm từ `from` → `to` trong suốt chương */
  from: CameraShot
  to: CameraShot
  /** độ xoá phông (bokeh) khi cận cảnh, 0 = tắt */
  bokeh?: number
}

/** Bố cục cảnh (đơn vị ≈ mét) — dùng chung cho camera và vật thể */
export const LAYOUT = {
  moon: [-34, 40, -95] as Vec3,
  tree: [0, 0, 0] as Vec3,
  treeHeight: 9,
  title: [0, 15.5, -14] as Vec3,
  snowman: [-5.6, 0, 5.4] as Vec3,
  /** tâm vòng đi dạo của đàn chim cánh cụt */
  penguins: [5.4, 0, 6.2] as Vec3,
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'night',
    kicker: 'Chương I',
    title: 'Silent Night',
    subtitle: 'Đêm thánh vô cùng — tuyết rơi trên bầu trời đầy sao.',
    duration: 8,
    from: { pos: [6, 44, 46], target: LAYOUT.moon },
    to: { pos: [2, 30, 38], target: [-6, 18, -40] },
  },
  {
    id: 'village',
    kicker: 'Chương II',
    title: 'The Snowy Village',
    subtitle: 'Ngôi làng nhỏ lên đèn, ấm áp giữa mùa đông.',
    duration: 8,
    from: { pos: [24, 15, 34], target: [0, 4, 0] },
    to: { pos: [13, 5.5, 21], target: [0, 3.5, 0] },
  },
  {
    id: 'friends',
    kicker: 'Chương III',
    title: 'Winter Friends',
    subtitle: 'Người tuyết và đàn cánh cụt nhỏ cũng háo hức đón Noel!',
    duration: 9,
    bokeh: 3,
    from: { pos: [-0.8, 2.2, 13], target: [-5, 1.3, 5.6] },
    to: { pos: [0.8, 2.2, 13], target: [5, 0.9, 6.2] },
  },
  {
    id: 'tree',
    kicker: 'Chương IV',
    title: 'Light the Tree',
    subtitle: 'Từng ngọn đèn bừng sáng trên cây thông Noel.',
    duration: 9,
    bokeh: 2.5,
    from: { pos: [8.5, 2.8, 11], target: [0, 4, 0] },
    to: { pos: [-7.5, 8.5, 11], target: [0, 7, 0] },
  },
  {
    id: 'gifts',
    kicker: 'Chương V',
    title: 'Gifts of Love',
    subtitle: 'Những món quà mở ra — gửi trao yêu thương.',
    duration: 8,
    bokeh: 3.5,
    from: { pos: [5.2, 1.7, 9.6], target: [0.4, 0.8, 3.6] },
    to: { pos: [-4.6, 2.5, 9.4], target: [-0.2, 1.0, 3.4] },
  },
  {
    id: 'santa',
    kicker: 'Chương VI',
    title: 'Here Comes Santa',
    subtitle: 'Ông già Noel cưỡi xe tuần lộc bay qua vầng trăng.',
    duration: 10,
    from: { pos: [9, 2.5, 24], target: [-14, 24, -50] },
    to: { pos: [5, 3.5, 22], target: [-8, 22, -40] },
  },
  {
    id: 'finale',
    kicker: 'Finale',
    title: 'Merry Christmas',
    subtitle: 'Chúc bạn một mùa Giáng Sinh an lành & năm mới hạnh phúc!',
    duration: 14,
    from: { pos: [0, 5, 28], target: [0, 11, -10] },
    to: { pos: [0, 8, 36], target: [0, 13, -10] },
  },
]

export const SANTA_CHAPTER = CHAPTERS.findIndex((c) => c.id === 'santa')
export const TREE_CHAPTER = CHAPTERS.findIndex((c) => c.id === 'tree')
export const GIFTS_CHAPTER = CHAPTERS.findIndex((c) => c.id === 'gifts')
export const FRIENDS_CHAPTER = CHAPTERS.findIndex((c) => c.id === 'friends')
export const FINALE_CHAPTER = CHAPTERS.findIndex((c) => c.id === 'finale')
