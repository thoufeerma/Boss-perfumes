import type { NextConfig } from "next";

// Sent on every response. Deliberately no script-src / style-src policy: the storefront
// loads Tabby, Paymob, Nomod and font scripts whose hosts change, and a wrong allowlist
// would break checkout. These headers block clickjacking, MIME sniffing, plugin content
// and <base> hijacking, and keep browsers on HTTPS.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), usb=(), interest-cohort=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  images: {
    // Resized, compressed WebP copies of product photos, made by this server and
    // kept on its disk (.next/cache/images). Free on a VPS. On a host that charges for
    // image optimization (Vercel's free plan ran out and showed no photos), set
    // NEXT_IMAGE_UNOPTIMIZED=true to serve the original files instead.
    unoptimized: process.env.NEXT_IMAGE_UNOPTIMIZED === "true",
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cms.bossperfumes.com',
      },
      {
        protocol: 'https',
        hostname: 'darkorange-newt-323940.hostingersite.com',
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/category/:slug((?!.*\\.(?:webp|jpg|jpeg|png|svg|avif|ico|gif)$).*)',
        destination: '/collections/:slug',
        permanent: true,
      },
      // The store page became the About Us page.
      { source: '/our-boutique', destination: '/about-us', permanent: true },
    ];
  },
};

export default nextConfig;
