import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The fridge pictures. The folder's number changes when they do, so a phone can keep them and never ask again.
  headers: async () => [{ source: "/fridge/v1/:file", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }],
};

export default nextConfig;
