import type { NextConfig } from 'next';

const API_ORIGIN = process.env.API_ORIGIN ?? 'http://127.0.0.1:8000';
const AGENT_ORIGIN = process.env.AGENT_ORIGIN ?? 'http://127.0.0.1:8001';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@ep/contracts'],
  images: {
    remotePatterns: [
      { protocol: 'http', hostname: '127.0.0.1' },
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'https', hostname: '**' },
    ],
  },
  /**
   * 本地开发单源：浏览器只访问 3000，Next 把 /api 与 /agent 代理到后端，
   * 避免 CORS 与 Cookie SameSite 问题。线上由 CLB/Nginx 承担同样职责。
   */
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${API_ORIGIN}/api/:path*` },
      { source: '/agent/:path*', destination: `${AGENT_ORIGIN}/agent/:path*` },
    ];
  },
};

export default nextConfig;
