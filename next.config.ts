import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // GitHub Pages serves static files only: `next build` writes the site to out/.
  output: 'export',
  images: {
    unoptimized: true
  }
};

export default nextConfig;
