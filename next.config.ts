import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pine Tar was retired; old links and home-screen icons land on Hit Points
  async redirects() {
    return [
      { source: '/baseball', destination: '/dice', permanent: false },
      { source: '/baseball/:path((?!sw\\.js$).*)', destination: '/dice', permanent: false },
    ];
  },
  async rewrites() {
    return [
      { source: '/rpg', destination: '/rpg/index.html' },
      { source: '/rpg/', destination: '/rpg/index.html' },
    ];
  },
};

export default nextConfig;
