// /libby end to end: her name and text from the API, and a booking made from
// the page, as a visitor would — open times picked day first in their own
// time zone, the length open at that time (each length its own booking
// type), the payment chosen, the form, the Turnstile token and the booking
// request, paying at the appointment or by card. Also a time taken
// meanwhile, an API that fails, and that the page shows nothing but her.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { start } from "./harness.mjs";

const PRICES = { 20: 4300, 40: 8600, 60: 12800 };

function type(minutes) {
  return {
    id: `libby-convention-${minutes}`,
    title: `Sports massage: ${minutes} minutes`,
    person: "Libby Levine",
    duration_minutes: minutes,
    time_zone: "America/Chicago",
    lengths: [],
    refund_notice_hours: 24,
    late_refund_percent: 0,
    prices: [
      { id: "regular", label: "Pay now", amount: PRICES[minutes], currency: "usd" },
      { id: "cash", label: "Pay at the appointment", amount: 0, currency: "usd" },
    ],
  };
}

// 9:00 AM is open at every length; 11:00 AM only at 20 and 60 minutes.
const NINE = "2027-01-08T15:00:00Z";
const ELEVEN = "2027-01-08T17:00:00Z";
function slots(minutes, open = [NINE, ELEVEN]) {
  return open
    .filter((at) => at === NINE || minutes !== 40)
    .map((at) => ({ starts_at: at, ends_at: new Date(Date.parse(at) + minutes * 60000).toISOString(), lengths: [] }));
}

const PAGE = { page: "libby", text: "Massage in Saint Paul.\n\nBook below.", links: [] };

let site;
before(async () => {
  site = await start();
});
after(async () => {
  await site?.close();
});

const minutesOf = (path) => Number(path.match(/libby-convention-(\d+)/)?.[1]);

function api({
  page = () => [200, { data: PAGE }],
  availability = (m) => [200, { data: { type: type(m), slots: slots(m) } }],
  book = (m, body) => [200, { data: { booking_id: "bk_1", type_id: type(m).id, starts_at: body.starts_at, ends_at: body.starts_at } }],
  payment = (m) => [
    200,
    { data: { payment_intent_id: "pi_1", client_secret: "pi_1_secret", publishable_key: "pk_test_1", amount: PRICES[m], currency: "usd" } },
  ],
} = {}) {
  return (method, path, body) => {
    if (path === "/v1/pages/libby") return page();
    if (path.endsWith("/availability")) return availability(minutesOf(path));
    if (path.endsWith("/payments")) return payment(minutesOf(path), body);
    return book(minutesOf(path), body);
  };
}

async function pickNine(page) {
  await page.getByRole("button", { name: "Book a session" }).click();
  await page.getByText("January 2027").waitFor();
  await page.getByRole("button", { name: "9:00 AM" }).click();
  await page.getByText("Fri, Jan 8 at 9:00 AM").waitFor();
  await page.getByPlaceholder("Your name").fill("Ann Example");
  await page.getByPlaceholder("Your email").fill("ann@example.com");
}

test("her name and text are shown, and nothing of anyone else", async () => {
  const { page } = await site.open("/libby/", api());
  await page.getByText("Massage in Saint Paul.").waitFor();
  assert.equal(await page.getByRole("heading", { level: 1 }).textContent(), "Libby Levine");
  assert.equal(await page.getByText("Book below.").count(), 1);
  const html = await page.content();
  assert.doesNotMatch(html.replace(/https:\/\/[a-z.]*kaianolevine\.com\//g, ""), /kaiano/i);
  assert.equal(await page.locator("a").count(), 0);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex, nofollow");
  await page.close();
});

test("the three lengths show as one booking, with only the lengths open at the time chosen", async () => {
  const { page } = await site.open("/libby/", api());
  await page.getByRole("button", { name: "Book a session" }).click();
  await page.getByText("20, 40 or 60 minutes with Libby Levine").waitFor();
  assert.equal(await page.locator("#bookingTitle").textContent(), "Sports massage");
  await page.getByRole("button", { name: "11:00 AM" }).click();
  assert.equal(await page.getByRole("radio", { name: "20 minutes" }).count(), 1);
  assert.equal(await page.getByRole("radio", { name: "40 minutes" }).count(), 0);
  assert.equal(await page.getByRole("radio", { name: "60 minutes" }).count(), 1);
  await page.getByText("Cancel at least 24 hours ahead for a full refund; with less notice, no refund.").waitFor();
  await page.close();
});

const SWITCH = "Need to pay at the appointment instead?";

for (const minutes of [20, 40, 60]) {
  const price = `$${PRICES[minutes] / 100}`;

  test(`${minutes} minutes: the online price and card payment are the default, with no choice of two`, async () => {
    const { page } = await site.open("/libby/", api());
    await pickNine(page);
    await page.getByRole("radio", { name: `${minutes} minutes` }).check();
    await page.getByRole("button", { name: `Pay ${price} by card →` }).waitFor();
    assert.equal(await page.getByRole("radio", { name: /Pay at the appointment/ }).count(), 0);
    assert.equal(await page.getByText("Free", { exact: true }).count(), 0);
    await page.getByText("Cancel at least 24 hours ahead for a full refund").waitFor();
    await page.getByRole("button", { name: SWITCH }).waitFor();
    await page.close();
  });

  test(`${minutes} minutes: paying at the appointment says what is due, books with no card, and can go back`, async () => {
    const { page, sent } = await site.open("/libby/", api());
    await pickNine(page);
    await page.getByRole("radio", { name: `${minutes} minutes` }).check();
    await page.getByRole("button", { name: SWITCH }).click();
    await page.getByText(`${price} due at the appointment`).waitFor();
    await page.getByText("Payment is at the start of the appointment.").waitFor();
    assert.equal(await page.getByText("Free", { exact: true }).count(), 0);
    assert.equal(await page.getByText("full refund").isVisible(), false);
    assert.equal(await page.getByRole("button", { name: /by card/ }).isVisible(), false);

    await page.getByRole("button", { name: "Pay online instead" }).click();
    await page.getByRole("button", { name: `Pay ${price} by card →` }).waitFor();
    await page.getByText("Cancel at least 24 hours ahead for a full refund").waitFor();
    await page.getByRole("button", { name: SWITCH }).click();
    await page.getByText(`${price} due at the appointment`).waitFor();
    await page.getByRole("button", { name: "Book →" }).click();

    await page.getByText(`Booked: Sports massage: ${minutes} minutes, Fri, Jan 8 at 9:00 AM.`).waitFor();
    assert.equal(sent.filter((r) => r.path.endsWith("/payments")).length, 0);
    const booking = sent.find((r) => r.path.endsWith("/bookings"));
    assert.equal(booking.path, `/v1/booking/types/libby-convention-${minutes}/bookings`);
    assert.deepEqual(booking.body, {
      starts_at: NINE,
      name: "Ann Example",
      email: "ann@example.com",
      turnstile_token: "e2e-token",
      option_id: "cash",
    });
    await page.close();
  });

  test(`${minutes} minutes: paying online holds the card for the price, then books with that payment`, async () => {
    const { page, sent } = await site.open("/libby/", api());
    await pickNine(page);
    await page.getByRole("radio", { name: `${minutes} minutes` }).check();
    assert.equal(await page.getByRole("button", { name: "Book →" }).isVisible(), false);
    await page.getByRole("button", { name: `Pay ${price} by card →` }).click();
    await page.getByText("Card field (pk_test_1)").waitFor();
    await page.getByRole("button", { name: "Book →" }).click();

    await page.getByText(`Your card was charged ${price}.`).waitFor();
    const payment = sent.find((r) => r.path.endsWith("/payments"));
    assert.equal(payment.path, `/v1/booking/types/libby-convention-${minutes}/payments`);
    assert.deepEqual(payment.body, { option_id: "regular", starts_at: NINE });
    const booking = sent.find((r) => r.path.endsWith("/bookings"));
    assert.equal(booking.path, `/v1/booking/types/libby-convention-${minutes}/bookings`);
    assert.equal(booking.body.option_id, "regular");
    assert.equal(booking.body.payment_intent_id, "pi_1");
    await page.close();
  });
}

test("a type with only one kind of price books without a switch", async () => {
  for (const [id, label, amount] of [
    ["regular", "Pay now", 4300],
    ["cash", "Pay at the appointment", 0],
  ]) {
    const only = (m) => ({ ...type(m), prices: [{ id, label, amount, currency: "usd" }] });
    const { page, sent } = await site.open(
      "/libby/",
      api({ availability: (m) => [200, { data: { type: only(m), slots: slots(m) } }] }),
    );
    await pickNine(page);
    assert.equal(await page.getByRole("button", { name: SWITCH }).isVisible(), false);
    assert.equal(await page.getByRole("button", { name: "Pay online instead" }).isVisible(), false);
    if (amount > 0) {
      await page.getByRole("button", { name: "Pay $43 by card →" }).click();
      await page.getByText("Card field (pk_test_1)").waitFor();
    }
    await page.getByRole("button", { name: "Book →" }).click();
    await page.getByText("Booked: Sports massage: 20 minutes").waitFor();
    assert.equal(sent.find((r) => r.path.endsWith("/bookings")).body.option_id, id);
    await page.close();
  }
});

test("changing the length drops a card payment opened for another", async () => {
  const { page } = await site.open("/libby/", api());
  await pickNine(page);
  await page.getByRole("button", { name: "Pay $43 by card →" }).click();
  await page.getByText("Card field (pk_test_1)").waitFor();
  await page.getByRole("radio", { name: "40 minutes" }).check();
  await page.getByRole("button", { name: "Pay $86 by card →" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Book →" }).isVisible(), false);
  await page.close();
});

test("a time taken meanwhile says so and shows the times again", async () => {
  let loads = 0;
  const { page } = await site.open(
    "/libby/",
    api({
      availability: (m) => {
        loads += 1;
        return [200, { data: { type: type(m), slots: slots(m, loads <= 3 ? [NINE, ELEVEN] : [ELEVEN]) } }];
      },
      book: () => [409, { error: { code: "slot_taken", message: "That time is not open" } }],
    }),
  );
  await pickNine(page);
  await page.getByRole("button", { name: SWITCH }).click();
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
  assert.equal(await page.getByRole("heading", { level: 1 }).textContent(), "Libby Levine");
  assert.equal(sent.filter((r) => r.method === "POST").length, 0);
  await page.close();
});
