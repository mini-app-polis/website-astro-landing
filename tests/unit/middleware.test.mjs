// The unlisted pages' own addresses (functions/_middleware.js): each serves
// its page at its root; every other host and path is served as built.

import { test } from "node:test";
import assert from "node:assert/strict";
import { onRequest, pageForHost } from "../../functions/_middleware.js";

test("each subdomain names its page, and any other host none", () => {
  assert.equal(pageForHost("libby.kaianolevine.com"), "/libby/");
  assert.equal(pageForHost("LINKS.kaianolevine.com:443"), "/links/");
  assert.equal(pageForHost("kaianolevine.com"), null);
  assert.equal(pageForHost("www.kaianolevine.com"), null);
  assert.equal(pageForHost("website-astro-landing.pages.dev"), null);
  assert.equal(pageForHost(undefined), null);
});

function context(url) {
  const served = [];
  return {
    served,
    request: new Request(url),
    env: { ASSETS: { fetch: async (req) => (served.push(new URL(req.url).pathname), new Response("page")) } },
    next: async () => (served.push("next"), new Response("as built")),
  };
}

test("a subdomain's root is its page", async () => {
  const ctx = context("https://libby.kaianolevine.com/");
  await onRequest(ctx);
  assert.deepEqual(ctx.served, ["/libby/"]);
});

test("other paths and hosts are served as built", async () => {
  for (const url of ["https://libby.kaianolevine.com/_astro/x.js", "https://kaianolevine.com/"]) {
    const ctx = context(url);
    await onRequest(ctx);
    assert.deepEqual(ctx.served, ["next"]);
  }
});
