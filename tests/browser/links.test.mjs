// /links end to end: the configured links from the API, one button each, in
// order; an empty list and an API that fails say so.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { start } from "./harness.mjs";

let site;
before(async () => {
  site = await start();
});
after(async () => {
  await site?.close();
});

const LINKS = [
  { label: "Lessons", url: "https://lessons.example" },
  { label: "Music", url: "https://music.example" },
];

test("the configured links are shown in order", async () => {
  const { page } = await site.open("/links/", () => [200, { data: { page: "links", text: "Hello.", links: LINKS } }]);
  await page.getByRole("link", { name: "Lessons" }).waitFor();
  const shown = await page.getByRole("link").evaluateAll((els) => els.map((a) => [a.textContent, a.getAttribute("href")]));
  assert.deepEqual(shown, LINKS.map((l) => [l.label, l.url]));
  assert.equal(await page.getByText("Hello.").count(), 1);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, nofollow");
  await page.close();
});

test("an empty list says so", async () => {
  const { page } = await site.open("/links/", () => [200, { data: { page: "links", text: "", links: [] } }]);
  await page.getByText("No links yet.").waitFor();
  assert.equal(await page.getByRole("link").count(), 0);
  await page.close();
});

test("an API that fails says the links are unavailable", async () => {
  const { page } = await site.open("/links/", () => [502, {}]);
  await page.getByText("Links are not available right now.").waitFor();
  await page.close();
});

test("links are grouped under their headings", async () => {
  const grouped = [
    { label: "Lessons", url: "https://lessons.example", group: "WCS" },
    { label: "Code", url: "https://code.example", group: "Software" },
    { label: "Events", url: "https://events.example", group: "WCS" },
    { label: "Misc", url: "https://misc.example", group: "Other" },
  ];
  const { page } = await site.open("/links/", () => [200, { data: { page: "links", text: "", links: grouped } }]);
  await page.getByRole("heading", { name: "WCS" }).waitFor();
  const headings = await page.getByRole("heading", { level: 2 }).allTextContents();
  assert.deepEqual(headings, ["WCS", "Software", "Other"]);
  const order = await page.getByRole("link").allTextContents();
  assert.deepEqual(order, ["Lessons", "Events", "Code", "Misc"]);
  await page.close();
});
