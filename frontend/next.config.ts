import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@printdesk/contracts', '@printdesk/editor-core', '@printdesk/print-engine'],
};

export default nextConfig;
