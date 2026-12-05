import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();
const onCloudflare = process.env.SEMGEN_TARGET === "cloudflare";

const nextConfig: NextConfig = {
  // a second build folder lets a production build run next to `npm run dev` (speed checks)
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  // online the app lives at likolight.com/semgen (see netlify.toml and docs/DECISIONS.md D23)
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  experimental: {
    // likolight.com forwards /semgen to Netlify: Server Actions must accept that origin
    serverActions: { allowedOrigins: ["likolight.com", "www.likolight.com"] },
  },
  // Cache Components hang on Cloudflare Workers for now (OpenNext warns it is not fully supported):
  // off for the Cloudflare build (docs/DECISIONS.md D24), on elsewhere.
  cacheComponents: !onCloudflare,
  partialPrefetching: !onCloudflare,
  // caption fonts never change under the same name: cache them for a year
  async headers() {
    return [
      {
        source: "/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withSentryConfig(withNextIntl(nextConfig), {
  silent: true,
  telemetry: false,
});
