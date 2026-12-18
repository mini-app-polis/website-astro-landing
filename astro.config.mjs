import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import requireEnv from "./integrations/require-env.mjs";

// Static output, uploaded to Cloudflare Pages by the canonical pipeline.
// `site` is the canonical origin: canonical and Open Graph URLs name this
// domain whichever address served the build (www, pages.dev, dev). The
// unlisted pages (/libby, /links) name their own subdomains instead, and
// functions/_middleware.js serves them there.
//
// Tailwind styles only the unlisted pages: they import it through their own
// layout, and the landing page keeps its stylesheet. They call the API in the
// browser, so a build needs its address and the Turnstile site key.
export default defineConfig({
  site: "https://kaianolevine.com",
  output: "static",
  trailingSlash: "ignore",
  integrations: [requireEnv(["PUBLIC_API_URL", "PUBLIC_TURNSTILE_SITE_KEY"])],
  vite: {
    plugins: [tailwindcss()],
  },
});
