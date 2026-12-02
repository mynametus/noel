import type { Metadata, Viewport } from 'next'
import { Be_Vietnam_Pro, Cinzel, Great_Vibes } from 'next/font/google'
import './globals.css'

const body = Be_Vietnam_Pro({ subsets: ['latin', 'vietnamese'], weight: ['300', '400', '600'], variable: '--font-body' })
const display = Cinzel({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-display' })
const script = Great_Vibes({ subsets: ['latin'], weight: '400', variable: '--font-script' })

export const metadata: Metadata = {
  title: 'Merry Christmas — Đêm Giáng Sinh 3D',
  description: 'Thiệp Giáng Sinh 3D điện ảnh: tuyết rơi, cây thông thắp sáng, quà tặng, ông già Noel, pháo hoa và nhạc Jingle Bells.',
  openGraph: {
    title: 'Merry Christmas ✦ Đêm Giáng Sinh 3D',
    description: 'Mở thiệp Giáng Sinh 3D điện ảnh dành riêng cho bạn.',
    type: 'website',
  },
}

export const viewport: Viewport = {
  themeColor: '#03040d',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${body.variable} ${display.variable} ${script.variable}`}>
      <body>{children}</body>
    </html>
  )
}
