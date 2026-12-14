// The destinations the page renders. Runs on Node's built-in type
// stripping (Node >= 22.18).

import { test } from "node:test";
import assert from "node:assert/strict";
import { destinations, displayHost, githubUrl } from "../../src/data/destinations.ts";

test("there are exactly two destinations, software then West Coast Swing", () => {
  assert.deepEqual(
    destinations.map((d) => d.title),
    ["Software Engineering", "West Coast Swing"],
  );
});

test("each destination opens its own kaianolevine.com subdomain over https", () => {
  const hosts = destinations.map((d) => {
    const url = new URL(d.href);
    assert.equal(url.protocol, "https:");
    return url.host;
  });
  assert.deepEqual(hosts, ["software.kaianolevine.com", "wcs.kaianolevine.com"]);
});

test("each destination lands on its own count and carries its own accent", () => {
  assert.deepEqual(
    destinations.map((d) => [d.count, d.accent]),
    [
      [1, "software"],
      [5, "wcs"],
    ],
  );
});

test("every destination has a description", () => {
  for (const d of destinations) {
    assert.ok(d.description.trim().length > 0, `${d.title} has no description`);
  }
});

test("displayHost shows the host without scheme or trailing slash", () => {
  assert.equal(displayHost("https://software.kaianolevine.com/"), "software.kaianolevine.com");
  assert.equal(displayHost("https://wcs.kaianolevine.com/path"), "wcs.kaianolevine.com");
});

test("the GitHub link is the owner's profile over https", () => {
  assert.equal(githubUrl, "https://github.com/kaianolevine");
});
