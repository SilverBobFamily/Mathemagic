import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: '/rpg', destination: '/rpg/index.html' },
      { source: '/rpg/', destination: '/rpg/index.html' },
    ];
  },
};

export default nextConfig;
