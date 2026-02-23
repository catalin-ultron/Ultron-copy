/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config, { isServer, nextRuntime }) => {
    // Externalize playwright-core ONLY for Node.js server routes.
    // Using experimental.serverComponentsExternalPackages broke all
    // edge-runtime routes (e.g. telegram-message webhook).
    if (isServer && nextRuntime === "nodejs") {
      config.externals.push("playwright-core");
    }
    return config;
  },
};

export default nextConfig;
