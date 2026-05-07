import type { NextConfig } from "next";

const springBackend =
  process.env.SPRING_BOOT_API_URL ?? "http://localhost:8080";

const nextConfig: NextConfig = {
  allowedDevOrigins: ['10.108.40.235', '192.168.56.1'],
  async rewrites() {
    // Browser calls Spring directly; configure CORS on the backend.
    if (process.env.NEXT_PUBLIC_API_URL) {
      return [];
    }

    const backend = springBackend.replace(/\/$/, "");
    
    return [
      {
        source: "/api/:path*",
        destination: `${backend}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
