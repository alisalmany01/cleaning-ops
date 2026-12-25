import type { NextConfig } from "next";

// Behind a host's proxy, forms are accepted only from the app's own public address.
const appHost = process.env.APP_URL && URL.canParse(process.env.APP_URL) ? new URL(process.env.APP_URL).host : null;

const nextConfig: NextConfig = {
  experimental: { serverActions: { bodySizeLimit: "60mb", allowedOrigins: appHost ? [appHost] : undefined } },
};

export default nextConfig;
