// Booking a meeting: days and times in the visitor's chosen time zone, the
// month calendar, the request, and what a refusal tells the visitor. Runs on
// Node's built-in type stripping (Node >= 22.18).

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  appointmentOption,
  asLengths,
  book,
  bookingBody,
  bookingError,
  defaultLength,
  defaultOption,
  dueText,
  fetchAvailability,
  formatAmount,
  groupByDay,
  lengthLabel,
  lengthsText,
  monthLabel,
  monthOf,
  monthWeeks,
  onlineOption,
  openLengths,
  policyText,
  shiftMonth,
  startPayment,
  timeZoneChoices,
  timeZoneLabel,
  visitorTimeZone,
  whenText,
} from "../../src/lib/booking.ts";

const TYPE = {
  id: "general-meeting",
  title: "General meeting",
  person: "Kaiano Levine",
  duration_minutes: 60,
  time_zone: "America/Chicago",
};

function respond(status, body) {
  return async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

test("open times are grouped by day in the person's time zone, in order", () => {
  const days = groupByDay(
    [
      { starts_at: "2026-12-19T15:00:00Z", ends_at: "2026-12-19T16:00:00Z" },
      { starts_at: "2026-12-18T15:00:00Z", ends_at: "2026-12-18T16:00:00Z" },
      // 11pm on the 18th in Chicago, though the 19th in UTC.
      { starts_at: "2026-12-19T05:00:00Z", ends_at: "2026-12-19T06:00:00Z" },
    ],
    "America/Chicago",
  );
  assert.deepEqual(
    days.map((d) => [d.key, d.slots.map((s) => s.label)]),
    [
      ["2026-12-18", ["9:00 AM", "11:00 PM"]],
      ["2026-12-19", ["9:00 AM"]],
    ],
  );
  assert.equal(days[0].label, "Fri, Dec 18");
  assert.deepEqual(groupByDay([], "America/Chicago"), []);
});

test("one open time reads as its day and time", () => {
  assert.equal(whenText("2026-12-18T15:00:00Z", "America/Chicago"), "Fri, Dec 18 at 9:00 AM");
});

test("the request trims what was typed", () => {
  assert.deepEqual(
    bookingBody({ startsAt: "2026-12-18T15:00:00Z", name: " Ann ", email: " ann@example.com ", turnstileToken: "tok" }),
    { starts_at: "2026-12-18T15:00:00Z", name: "Ann", email: "ann@example.com", turnstile_token: "tok" },
  );
});

test("a refusal tells the visitor what to do", () => {
  assert.match(bookingError(409, "slot_taken"), /just taken/);
  assert.match(bookingError(400, "challenge_failed"), /spam check/);
  assert.match(bookingError(422, "validation_error"), /name, email/);
  assert.match(bookingError(502, "booking_failed"), /contact page/);
  assert.match(bookingError(0), /contact page/);
});

test("availability is read from the type's route, and a failure says so", async () => {
  let asked = "";
  const fetcher = async (url) => {
    asked = url;
    return respond(200, { data: { type: TYPE, slots: [] } })();
  };
  const got = await fetchAvailability("https://api.example.com/", "general-meeting", fetcher);
  assert.equal(asked, "https://api.example.com/v1/booking/types/general-meeting/availability");
  assert.equal(got.type.title, TYPE.title);
  await assert.rejects(fetchAvailability("https://api.example.com", "x", respond(502, {})), /could not be loaded/);
  await assert.rejects(
    fetchAvailability("https://api.example.com", "x", async () => {
      throw new TypeError("network");
    }),
    /could not be loaded/,
  );
});

test("a booking answers with its id, or why it was refused", async () => {
  const body = bookingBody({ startsAt: "2026-12-18T15:00:00Z", name: "Ann", email: "a@b.co", turnstileToken: "t" });
  let sent = null;
  const done = await book("https://api.example.com", "general-meeting", body, async (url, init) => {
    sent = { url, method: init.method, body: JSON.parse(init.body) };
    return respond(200, {
      data: { booking_id: "bk_1", starts_at: "2026-12-18T15:00:00Z", ends_at: "2026-12-18T16:00:00Z" },
    })();
  });
  assert.equal(sent.url, "https://api.example.com/v1/booking/types/general-meeting/bookings");
  assert.equal(sent.method, "POST");
  assert.deepEqual(sent.body, body);
  assert.deepEqual(done, { ok: true, bookingId: "bk_1", startsAt: "2026-12-18T15:00:00Z", endsAt: "2026-12-18T16:00:00Z" });

  const taken = await book("https://api.example.com", "general-meeting", body, respond(409, { error: { code: "slot_taken" } }));
  assert.deepEqual([taken.ok, taken.status], [false, 409]);
  assert.match(taken.message, /just taken/);

  const offline = await book("https://api.example.com", "general-meeting", body, async () => {
    throw new TypeError("network");
  });
  assert.deepEqual([offline.ok, offline.status], [false, 0]);
});

test("a month's calendar runs Sunday first, with blanks outside the month", () => {
  const weeks = monthWeeks("2027-01");
  // January 2027 starts on a Friday and has 31 days.
  assert.equal(weeks.length, 6);
  assert.deepEqual(weeks[0], [null, null, null, null, null, "2027-01-01", "2027-01-02"]);
  assert.equal(weeks[5][0], "2027-01-31");
  assert.deepEqual(weeks[5].slice(1), [null, null, null, null, null, null]);
  assert.ok(weeks.every((w) => w.length === 7));
  // February 2026 starts on a Sunday and fills exactly four weeks.
  assert.equal(monthWeeks("2026-02").length, 4);
});

test("months step across years and read as words", () => {
  assert.equal(monthOf("2026-12-18"), "2026-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
  assert.equal(monthLabel("2027-01"), "January 2027");
});

test("the visitor picks from every time zone, their own and the person's included", () => {
  const zones = timeZoneChoices("America/Chicago", "Etc/Unknown-Zone");
  assert.ok(zones.includes("America/Chicago"));
  assert.ok(zones.includes("Etc/Unknown-Zone"));
  assert.ok(zones.includes("Europe/London"));
  assert.deepEqual(zones, [...zones].sort());
  assert.equal(new Set(zones).size, zones.length);
  assert.equal(timeZoneLabel("America/New_York"), "America/New York");
});

test("the visitor's own time zone is the browser's", () => {
  assert.equal(visitorTimeZone("America/Chicago"), Intl.DateTimeFormat().resolvedOptions().timeZone);
});

test("the same open time lands on the day and hour of the zone it is shown in", () => {
  const slots = [{ starts_at: "2026-12-19T05:00:00Z", ends_at: "2026-12-19T06:00:00Z" }];
  assert.deepEqual(
    groupByDay(slots, "America/Chicago").map((d) => [d.key, d.slots[0].label]),
    [["2026-12-18", "11:00 PM"]],
  );
  assert.deepEqual(
    groupByDay(slots, "America/New_York").map((d) => [d.key, d.slots[0].label]),
    [["2026-12-19", "12:00 AM"]],
  );
  assert.equal(whenText("2026-12-19T05:00:00Z", "America/New_York"), "Sat, Dec 19 at 12:00 AM");
});

const LENGTHS = {
  type: { ...TYPE, duration_minutes: 29, lengths: [29, 14, 44, 59].map((minutes) => ({ minutes, prices: [] })) },
  slots: [
    { starts_at: "2027-01-08T15:00:00Z", ends_at: "2027-01-08T15:29:00Z", lengths: [29, 14, 44] },
    { starts_at: "2027-01-08T15:30:00Z", ends_at: "2027-01-08T15:44:00Z", lengths: [14] },
  ],
};

test("the lengths open at a time read shortest first, and a type with one length has none", () => {
  assert.deepEqual(openLengths(LENGTHS, "2027-01-08T15:00:00Z"), [14, 29, 44]);
  assert.deepEqual(openLengths(LENGTHS, "2027-01-08T15:30:00Z"), [14]);
  assert.deepEqual(openLengths(LENGTHS, "2027-01-09T15:00:00Z"), []);
  assert.deepEqual(openLengths({ type: TYPE, slots: [{ starts_at: "x", ends_at: "y" }] }, "x"), []);
});

test("the type's default length is chosen first when open, else the shortest", () => {
  assert.equal(defaultLength(LENGTHS, [14, 29, 44]), 29);
  assert.equal(defaultLength(LENGTHS, [14]), 14);
  assert.equal(defaultLength(LENGTHS, []), undefined);
});

test("lengths read as words", () => {
  assert.equal(lengthLabel(29), "29 minutes");
  assert.equal(lengthsText(LENGTHS.type), "14, 29, 44 or 59 minutes");
  assert.equal(lengthsText(TYPE), "60 minutes");
});

test("the request carries the length only when one was chosen", () => {
  const base = { startsAt: "2027-01-08T15:00:00Z", name: "Ann", email: "a@b.co", turnstileToken: "t" };
  assert.equal(bookingBody({ ...base, minutes: 14 }).minutes, 14);
  assert.equal("minutes" in bookingBody(base), false);
  assert.match(bookingError(422, "invalid_length"), /length is not offered/);
});

function perLength(minutes, starts) {
  return {
    type: { ...TYPE, id: `massage-${minutes}`, title: `Massage: ${minutes} minutes`, duration_minutes: minutes },
    slots: starts.map((at) => ({ starts_at: at, ends_at: at })),
  };
}

test("types one per length are offered as one, each time with the lengths open then", () => {
  const nine = "2027-01-08T15:00:00Z";
  const eleven = "2027-01-08T17:00:00Z";
  const one = asLengths([perLength(20, [eleven, nine]), perLength(40, [nine]), perLength(60, [nine, eleven])]);
  assert.equal(one.type.id, "massage-20");
  assert.deepEqual(one.type.lengths, [{ minutes: 20 }, { minutes: 40 }, { minutes: 60 }]);
  assert.deepEqual(one.slots.map((s) => s.starts_at), [nine, eleven]);
  assert.deepEqual(openLengths(one, nine), [20, 40, 60]);
  assert.deepEqual(openLengths(one, eleven), [20, 60]);
  assert.equal(defaultLength(one, [40, 60]), 40);
  assert.equal(lengthsText(one.type), "20, 40 or 60 minutes");
});

test("prices read as money, the first option is chosen first, and a type with none books free", () => {
  assert.equal(formatAmount(4300, "usd"), "$43");
  assert.equal(formatAmount(4350, "usd"), "$43.50");
  assert.equal(formatAmount(0, "usd"), "Free");
  const prices = [
    { id: "regular", label: "Pay now", amount: 4300, currency: "usd" },
    { id: "cash", label: "Pay at the appointment", amount: 0, currency: "usd" },
  ];
  assert.equal(defaultOption({ ...TYPE, prices }).id, "regular");
  assert.equal(defaultOption(TYPE), undefined);
  // Online first, whichever order the API lists them in.
  assert.equal(defaultOption({ ...TYPE, prices: [...prices].reverse() }).id, "regular");
  assert.equal(onlineOption({ ...TYPE, prices }).id, "regular");
  assert.equal(appointmentOption({ ...TYPE, prices }).id, "cash");
  assert.equal(onlineOption({ ...TYPE, prices: [prices[1]] }), undefined);
  assert.equal(appointmentOption({ ...TYPE, prices: [prices[0]] }), undefined);
  assert.equal(defaultOption({ ...TYPE, prices: [prices[1]] }).id, "cash");
});

test("paying at the appointment states the online price as due, never Free", () => {
  for (const [amount, text] of [
    [4300, "$43 due at the appointment"],
    [8600, "$86 due at the appointment"],
    [12800, "$128 due at the appointment"],
  ]) {
    assert.equal(dueText({ id: "regular", label: "Pay now", amount, currency: "usd" }), text);
  }
});

test("the cancellation policy reads as a sentence, and a type with none states none", () => {
  assert.equal(
    policyText({ ...TYPE, refund_notice_hours: 24, late_refund_percent: 0 }),
    "Cancel at least 24 hours ahead for a full refund; with less notice, no refund.",
  );
  assert.match(policyText({ ...TYPE, refund_notice_hours: 48, late_refund_percent: 50 }), /a 50% refund/);
  assert.equal(policyText(TYPE), null);
});

test("the request carries the option and the payment only when there are some", () => {
  const base = { startsAt: "2027-01-08T15:00:00Z", name: "Ann", email: "a@b.co", turnstileToken: "t" };
  const paid = bookingBody({ ...base, optionId: "regular", paymentIntentId: "pi_1" });
  assert.equal(paid.option_id, "regular");
  assert.equal(paid.payment_intent_id, "pi_1");
  assert.equal("option_id" in bookingBody(base), false);
  assert.equal("payment_intent_id" in bookingBody({ ...base, optionId: "cash" }), false);
  assert.match(bookingError(402, "payment_not_authorized"), /card was not approved/);
});

test("a card payment is opened on the type's route, and a failure says so", async () => {
  let sent = null;
  const opened = await startPayment("https://api.example.com/", "massage-40", "regular", "2027-01-08T15:00:00Z", async (url, init) => {
    sent = { url, method: init.method, body: JSON.parse(init.body) };
    return respond(200, {
      data: { payment_intent_id: "pi_1", client_secret: "s", publishable_key: "pk", amount: 8600, currency: "usd" },
    })();
  });
  assert.equal(sent.url, "https://api.example.com/v1/booking/types/massage-40/payments");
  assert.equal(sent.method, "POST");
  assert.deepEqual(sent.body, { option_id: "regular", starts_at: "2027-01-08T15:00:00Z" });
  assert.deepEqual(opened, { ok: true, paymentIntentId: "pi_1", clientSecret: "s", publishableKey: "pk", amount: 8600, currency: "usd" });

  const refused = await startPayment("https://api.example.com", "x", "regular", "t", respond(502, {}));
  assert.deepEqual([refused.ok, /could not be started/.test(refused.message)], [false, true]);
  const offline = await startPayment("https://api.example.com", "x", "regular", "t", async () => {
    throw new TypeError("network");
  });
  assert.equal(offline.ok, false);
});
