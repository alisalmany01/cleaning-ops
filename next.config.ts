import type { NextConfig } from "next";

// Behind a host's proxy, forms are accepted only from the app's own public address.
const appHost = process.env.APP_URL && URL.canParse(process.env.APP_URL) ? new URL(process.env.APP_URL).host : null;

// The sample-data preview has no real data to protect, and its proxy address varies.
const allowedOrigins = [...(appHost ? [appHost] : []), ...(process.env.SAMPLE_DATA ? ["**.run.app", "**.google.com", "**.goog"] : [])];

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: { serverActions: { bodySizeLimit: "60mb", allowedOrigins } },
};

export default nextConfig;
