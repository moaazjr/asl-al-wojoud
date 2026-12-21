import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; frame-ancestors 'self'" },
      ],
    }];
  },
  images: {
    qualities: [75, 90],
  },
  serverExternalPackages: [
    "@google-analytics/data",
    "google-gax",
    "proto3-json-serializer",
    "protobufjs",
    "long",
  ],
  async redirects() {
    return [
      { source: "/about", destination: "/author", permanent: true },
    ];
  },
};

export default nextConfig;
