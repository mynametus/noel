import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Cache dài hạn cho tài nguyên tĩnh nặng (HDRI, model, texture, audio)
  async headers() {
    return [
      {
        source: '/:dir(hdri|models|textures|fonts|audio)/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800, immutable' }],
      },
    ]
  },
}

export default nextConfig
