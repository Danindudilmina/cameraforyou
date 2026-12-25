import type { NextConfig } from "next";

// Security headers for every page (spec 13). form-action allows the hand-over form to PayHere.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self' https://sandbox.payhere.lk https://www.payhere.lk",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Test version only (npm run dev:wifi): lets phones on the owner's home Wi-Fi open the site.
  // Has no effect on the published site. Without the laptop's Wi-Fi address here the phone gets the
  // page but not its scripts, so no button works. Some Wi-Fi (the Dell's office network) uses 172.16–31.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
  // The online ID step was removed (19 Dec 2026): old links go to Review (the ?b= booking code is kept).
  async redirects() {
    return [{ source: "/checkout/verify", destination: "/checkout/review", permanent: false }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The QR reader (1 MB): its address carries its version, so phones keep it and scanning starts at once.
      { source: "/vendor/zxing_reader.wasm", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
