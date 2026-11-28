import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["node:sqlite"],
  outputFileTracingIncludes: {
    "/**": ["./data/pbl_csv/*.csv", "./data/grant_csv/*.csv"],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
