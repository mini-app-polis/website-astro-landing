import { defineConfig } from "astro/config";

// Static output, uploaded to Cloudflare Pages by the canonical pipeline.
// `site` is the canonical origin: canonical and Open Graph URLs name this
// domain whichever address served the build (www, pages.dev, dev).
export default defineConfig({
  site: "https://kaianolevine.com",
  output: "static",
  trailingSlash: "ignore",
});
