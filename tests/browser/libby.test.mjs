// /libby end to end: her name and text from the API, and a booking made from
// the page, as a visitor would — open times picked day first in their own
// time zone, the form, the Turnstile token and the booking request. Also a
// time taken meanwhile, an API that fails, and that the page shows nothing
// but her.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { start } from "./harness.mjs";

const TYPE = {
  id: "libby-massage",
  title: "Massage",
  person: "Libby Wooton",
  duration_minutes: 60,
  time_zone: "America/Chicago",
  lengths: [],
};
const SLOTS = [
  { starts_at: "2027-01-08T15:00:00Z", ends_at: "2027-01-08T16:00:00Z", lengths: [] },
  { starts_at: "2027-01-08T17:00:00Z", ends_at: "2027-01-08T18:00:00Z", lengths: [] },
];
const PAGE = { page: "libby", text: "Massage in Saint Paul.\n\nBook below.", links: [] };

let site;
before(async () => {
  site = await start();
});
after(async () => {
  await site?.close();
});

function api({ page = () => [200, { data: PAGE }], availability, book }) {
  return (method, path) => {
    if (path === "/v1/pages/libby") return page();
    if (path.endsWith("/availability")) return availability();
    return book();
  };
}

test("her name and text are shown, and nothing of anyone else", async () => {
  const { page } = await site.open("/libby/", api({ availability: () => [200, { data: { type: TYPE, slots: SLOTS } }] }));
  await page.getByText("Massage in Saint Paul.").waitFor();
  assert.equal(await page.getByRole("heading", { level: 1 }).textContent(), "Libby Wooton");
  assert.equal(await page.getByText("Book below.").count(), 1);
  const html = await page.content();
  assert.doesNotMatch(html.replace(/https:\/\/[a-z.]*kaianolevine\.com\//g, ""), /kaiano/i);
  assert.equal(await page.locator("a").count(), 0);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, nofollow");
  await page.close();
});

test("a time is booked from the page end to end", async () => {
  const { page, sent } = await site.open(
    "/libby/",
    api({
      availability: () => [200, { data: { type: TYPE, slots: SLOTS } }],
      book: () => [200, { data: { booking_id: "bk_1", type_id: TYPE.id, starts_at: SLOTS[0].starts_at, ends_at: SLOTS[0].ends_at } }],
    }),
  );
  await page.getByRole("button", { name: "Book a session" }).click();
  await page.getByText("January 2027").waitFor();
  await page.getByRole("button", { name: "9:00 AM" }).click();
  await page.getByText("Fri, Jan 8 at 9:00 AM").waitFor();
  await page.getByPlaceholder("Your name").fill("Ann Example");
  await page.getByPlaceholder("Your email").fill("ann@example.com");
  await page.getByRole("button", { name: "Book →" }).click();

  await page.getByText("Booked: Massage, Fri, Jan 8 at 9:00 AM.").waitFor();
  const booking = sent.find((r) => r.method === "POST");
  assert.equal(booking.path, "/v1/booking/types/libby-massage/bookings");
  assert.deepEqual(booking.body, {
    starts_at: SLOTS[0].starts_at,
    name: "Ann Example",
    email: "ann@example.com",
    turnstile_token: "e2e-token",
  });
  await page.close();
});

test("a time taken meanwhile says so and shows the times again", async () => {
  let loads = 0;
  const { page } = await site.open(
    "/libby/",
    api({
      availability: () => {
        loads += 1;
        return [200, { data: { type: TYPE, slots: loads === 1 ? SLOTS : SLOTS.slice(1) } }];
      },
      book: () => [409, { error: { code: "slot_taken", message: "That time is not open" } }],
    }),
  );
  await page.getByRole("button", { name: "Book a session" }).click();
  await page.getByRole("button", { name: "9:00 AM" }).click();
  await page.getByPlaceholder("Your name").fill("Ann Example");
  await page.getByPlaceholder("Your email").fill("ann@example.com");
  await page.getByRole("button", { name: "Book →" }).click();
  await page.getByText("That time was just taken.").waitFor();
  await page.getByRole("button", { name: "11:00 AM" }).waitFor();
  await page.close();
});

test("an API that cannot be reached leaves her name and says the times could not load", async () => {
  const { page, sent } = await site.open(
    "/libby/",
    api({
      page: () => [502, {}],
      availability: () => [502, { error: { code: "booking_unavailable", message: "x" } }],
      book: () => [500, {}],
    }),
  );
  await page.getByRole("button", { name: "Book a session" }).click();
  await page.getByText("Open times could not be loaded just now.").waitFor();
  assert.equal(await page.getByRole("heading", { level: 1 }).textContent(), "Libby Wooton");
  assert.equal(sent.filter((r) => r.method === "POST").length, 0);
  await page.close();
});
