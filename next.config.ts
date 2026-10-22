import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  async rewrites() {
    return [
      // Yao Agents engine metadata endpoint (proxied to the hub on port 5099)
      { source: "/.well-known/yao", destination: "http://127.0.0.1:5099/.well-known/yao" },
    ];
  },
};

export default nextConfig;
