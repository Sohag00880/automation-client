import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

const localNetworkHosts = Object.values(networkInterfaces()).flatMap(addresses => (addresses ?? [])
  .filter(address => address.family === "IPv4" && !address.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address.address))
  .map(address => address.address));

const nextConfig: NextConfig = {
  allowedDevOrigins: localNetworkHosts,
  async rewrites() {
    // Keep API cookies and viewer WebSockets on the frontend's origin.
    // LAN devices only need access to the Next.js port, not the API port.
    const backend = (process.env.API_PROXY_TARGET ?? "http://127.0.0.1:5000").replace(/\/$/, "");
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: process.cwd(),
    rules: {
      // Tailwind processes the entry stylesheet; CSS Modules use Next's native loader.
      "globals.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
