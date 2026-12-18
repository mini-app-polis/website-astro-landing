// End to end: the page as it is served. With SITE_URL set (ci.yml's smoke
// job, after the pipeline deploys) it reads the deployed site; without it,
// it reads this checkout's build in dist/, so run `npm run build` first.
// Read-only either way.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const siteUrl = process.env.SITE_URL?.trim();

function origin() {
  let url = siteUrl;
  if (!/^https?:\/\//.test(url)) url = `https://${url}`;
  return url.replace(/\/+$/, "");
}

async function load(path) {
  if (siteUrl) {
    const res = await fetch(origin() + path, { redirect: "follow" });
    return { status: res.status, type: res.headers.get("content-type") ?? "", body: await res.text() };
  }
  const file = path.endsWith("/") ? `${path.replace(/^\//, "")}index.html` : path.replace(/^\//, "");
  const body = await readFile(new URL(`../../dist/${file}`, import.meta.url), "utf8");
  const type = file.endsWith(".html") ? "text/html" : file.endsWith(".svg") ? "image/svg+xml" : "text/plain";
  return { status: 200, type, body };
}

function hrefs(html) {
  return [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map((m) => m[1]);
}

test("the home page loads as HTML with the name as its heading", async () => {
  const page = await load("/");
  assert.equal(page.status, 200);
  assert.match(page.type, /text\/html/);
  assert.match(page.body, /<h1[^>]*>Kaiano <em>Levine<\/em><\/h1>/);
  assert.match(page.body, /<title>Kaiano Levine<\/title>/);
});

test("the page links to both sites and to GitHub, and nowhere else", async () => {
  const links = hrefs((await load("/")).body).sort();
  assert.deepEqual(links, [
    "https://github.com/kaianolevine",
    "https://software.kaianolevine.com/",
    "https://wcs.kaianolevine.com/",
  ]);
});

test("the canonical URL names kaianolevine.com", async () => {
  const page = await load("/");
  assert.match(page.body, /<link rel="canonical" href="https:\/\/kaianolevine\.com\/"/);
});

test("the favicon and robots.txt are served", async () => {
  const icon = await load("/favicon.svg");
  assert.equal(icon.status, 200);
  assert.match(icon.body, /<svg/);
  const robots = await load("/robots.txt");
  assert.equal(robots.status, 200);
  assert.match(robots.body, /User-agent: \*/);
});

for (const [path, canonical] of [
  ["/libby/", "https://libby.kaianolevine.com/"],
  ["/links/", "https://links.kaianolevine.com/"],
]) {
  test(`${path} is served unlisted, at its own canonical address`, async () => {
    const page = await load(path);
    assert.equal(page.status, 200);
    assert.match(page.type, /text\/html/);
    assert.match(page.body, /<meta name="robots" content="noindex, nofollow"/);
    assert.ok(page.body.includes(`<link rel="canonical" href="${canonical}"`), `${path} canonical is not ${canonical}`);
    assert.deepEqual(hrefs(page.body), []);
  });
}

test("the home page does not link to the unlisted pages", async () => {
  const links = hrefs((await load("/")).body);
  assert.equal(links.some((l) => /libby|links\./.test(l)), false);
});
