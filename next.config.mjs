/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // pdfkit reads its font .afm files from node_modules at runtime; keeping it
    // external preserves the directory layout so Helvetica.afm resolves correctly.
    serverComponentsExternalPackages: [
      "playwright-core",
      "@e2b/code-interpreter",
      "pdfkit",
    ],
  },
  // Ensure pdfkit's data files (Helvetica.afm, etc.) are included in the standalone
  // build output (used by Railway/Vercel serverless). Without this, Next's file
  // tracer strips the data/ directory and pdfkit throws "ENOENT: Helvetica.afm".
  outputFileTracingIncludes: {
    "/api/**/*": [
      "./node_modules/pdfkit/js/data/**/*",
      "./node_modules/pdfkit/js/data/*.afm",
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
