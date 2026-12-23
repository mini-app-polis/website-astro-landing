// What the landing site's unlisted pages expect of api-kaianolevine-com
// (TEST-016): /libby and /links read their content, and /libby reads and
// books Libby's booking type.
//
// One test per call the pages make, asserting the fields they read — not the
// API's whole schema. See harness.mjs for the guard and why this suite is
// read-only.

import { before, test } from "node:test";
import assert from "node:assert/strict";
import { call, expectData, expectError, expectShape, waitUntilReady } from "./harness.mjs";

before(() => waitUntilReady());

const PAGE = { page: "string", text: "string", links: "array" };

for (const name of ["libby", "links"]) {
  test(`GET /v1/pages/${name} — the /${name} page's content`, async () => {
    const path = `/v1/pages/${name}`;
    const data = expectData(await call(path), path);
    expectShape(data, PAGE, path);
    assert.equal(data.page, name);
    data.links.forEach((link, i) => expectShape(link, { label: "string", url: "string" }, `${path}.links[${i}]`));
  });
}

test("GET /v1/pages/{page} — a page with no content is a 404, which the page shows as unavailable", async () => {
  const path = "/v1/pages/no-such-page";
  expectError(await call(path), path, 404, "not_found");
});

for (const id of ["libby-convention-20", "libby-convention-40", "libby-convention-60"]) {
  test(`GET /v1/booking/types/${id}/availability — /libby's open times at one length, naming only her`, async () => {
    const path = `/v1/booking/types/${id}/availability`;
    const { type, slots } = expectData(await call(path), path);
    expectShape(type, {
      id: "string",
      title: "string",
      person: "string",
      duration_minutes: "number",
      time_zone: "string",
      refund_notice_hours: "number",
      late_refund_percent: "number",
    }, `${path}.type`);
    assert.equal(type.person, "Libby Levine");
    assert.ok(Array.isArray(type.prices) && type.prices.length > 0, `${path} type.prices is not a list of options`);
    type.prices.forEach((p, i) =>
      expectShape(p, { id: "string", label: "string", amount: "number", currency: "string" }, `${path}.type.prices[${i}]`),
    );
    assert.ok(Array.isArray(slots), `${path} slots is not a list`);
    slots.slice(0, 5).forEach((slot, i) =>
      expectShape(slot, { starts_at: "string", ends_at: "string" }, `${path}.slots[${i}]`),
    );
  });
}

test("POST /v1/booking/types/libby-convention-60/bookings without a Turnstile token is refused", async () => {
  const path = "/v1/booking/types/libby-convention-60/bookings";
  const res = await call(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      starts_at: "2026-12-18T15:00:00Z",
      name: "Contract Suite",
      email: "contract-suite@example.com",
      turnstile_token: "",
    }),
  });
  expectError(res, path, 422);
});
