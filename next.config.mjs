/** @type {import('next').NextConfig} */
const nextConfig = {
  // Produces .next/standalone with a self-contained server.js + minimal
  // node_modules — required by the Cloud Run Dockerfile so the runtime image
  // stays small (~200 MB) instead of shipping the full node_modules tree.
  output: "standalone",
  // Disable next/image optimization. Optimized URLs go through /_next/image
  // which needs `sharp` in the runtime container; sharp isn't reliable inside
  // the slim Cloud Run image, so images silently 500 and render broken.
  // Unoptimized mode serves the files directly from /public — a single PNG
  // logo doesn't need runtime optimization anyway.
  images: {
    unoptimized: true,
  },
  experimental: {
    // These packages read data from node_modules at runtime; keeping them
    // external preserves the directory layout so resolution works correctly.
    serverComponentsExternalPackages: [
      "playwright-core",
      "@browserbasehq/sdk",
      "@e2b/code-interpreter",
      "pdfkit",
    ],
  },
  // Ensure runtime-external packages are included in the standalone build
  // output (used by Railway/Vercel serverless). Without this, Next's file
  // tracer strips them and we get "Cannot find module" at runtime.
  //   - pdfkit: data/*.afm font metrics (Helvetica.afm etc.)
  //   - playwright-core + @browserbasehq/sdk: required by the Reddit fallback
  //     in src/lib/reddit.ts. They are marked external above (so webpack
  //     doesn't bundle them), which means they MUST be traced in explicitly
  //     or the serverless function will MODULE_NOT_FOUND at runtime.
  outputFileTracingIncludes: {
    "/api/**/*": [
      "./node_modules/pdfkit/**/*",
      "./node_modules/playwright-core/**/*",
      "./node_modules/@browserbasehq/sdk/**/*",
    ],
  },
  webpack: (config) => {
    // Required for react-pdf (pdfjs-dist uses optional canvas/encoding modules)
    config.resolve.alias.canvas = false;
    config.resolve.alias.encoding = false;
    return config;
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
