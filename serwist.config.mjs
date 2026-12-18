// Serwist "configurator" mode: works with Turbopack and Cache Components.
// `pnpm build` runs `next build` then `serwist build`, which bundles app/sw.ts into public/sw.js
// with a precache manifest of the static assets.
import { serwist } from "@serwist/next/config";

export default serwist({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  // Pages are user-specific (Partial Prerendering): never precache their HTML shells.
  precachePrerendered: false,
});
