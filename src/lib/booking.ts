// Booking a meeting through the API (GET /v1/booking/types/{id}/availability,
// POST .../bookings): the open times of one booking type, grouped by day in the
// visitor's chosen time zone and laid out as a month calendar, and booking one. YouCanBookMe is the engine underneath; the visitor never
// leaves the site.
//
// A copy of the WCS site's booking library, without the address a lesson
// elsewhere needs. The two copies are kept in step by hand. This one also
// offers lengths: when the type's YouCanBookMe page lets the booker choose how
// long the meeting is, the API lists the lengths and which are open at each
// time, and the booking carries the length chosen; and several types, one per
// length, can be offered as one (asLengths), the booking then going to the
// type of the length chosen. A type's price options are chosen from, and a
// paid one is held on the card (startPayment) until the booking is made.

/** One length a type can be booked at. */
export interface Length {
  minutes: number;
}

/** A price a visitor can choose (amount in cents). */
export interface PriceOption {
  id: string;
  label: string;
  amount: number;
  currency: string;
}

/** What the availability route says of a booking type. */
export interface BookingType {
  id: string;
  title: string;
  person: string;
  /** With lengths, the default's. */
  duration_minutes: number;
  time_zone: string;
  /** The lengths to choose from, the default first; none for one length. */
  lengths?: Length[];
  refund_notice_hours?: number;
  late_refund_percent?: number;
  prices?: PriceOption[];
}

export interface Slot {
  starts_at: string;
  ends_at: string;
  /** With lengths, the minutes open at this time. */
  lengths?: number[];
}

export interface Availability {
  type: BookingType;
  slots: Slot[];
}

/** One day's open times, in the time zone they are shown in. */
export interface Day {
  key: string;
  label: string;
  slots: { starts_at: string; label: string }[];
}

/** The open times grouped by day, in ``timeZone`` (the visitor's choice), in order. */
export function groupByDay(slots: Slot[], timeZone: string, locale = "en-US"): Day[] {
  const dayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dayLabel = new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const timeLabel = new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });
  const days = new Map<string, Day>();
  const ordered = [...slots].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  for (const slot of ordered) {
    const at = new Date(slot.starts_at);
    const key = dayKey.format(at);
    let day = days.get(key);
    if (!day) {
      day = { key, label: dayLabel.format(at), slots: [] };
      days.set(key, day);
    }
    day.slots.push({ starts_at: slot.starts_at, label: timeLabel.format(at) });
  }
  return [...days.values()];
}

/** One open time as the visitor reads it: "Fri, Dec 18 at 9:00 AM". */
export function whenText(startsAt: string, timeZone: string, locale = "en-US"): string {
  const day = groupByDay([{ starts_at: startsAt, ends_at: startsAt }], timeZone, locale)[0];
  return `${day?.label} at ${day?.slots[0]?.label}`;
}

/** The visitor's own time zone, or ``fallback`` when the browser does not say. */
export function visitorTimeZone(fallback: string): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || fallback;
  } catch {
    return fallback;
  }
}

/** The time zones a visitor can pick from, in order, always including ``wanted``. */
export function timeZoneChoices(...wanted: string[]): string[] {
  let all: string[] = [];
  try {
    all = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  } catch {
    all = [];
  }
  return [...new Set([...all, ...wanted])].sort();
}

/** A time zone as the visitor reads it: "America/New York". */
export function timeZoneLabel(timeZone: string): string {
  return timeZone.replaceAll("_", " ");
}

/** The month ("2027-01") a day key ("2027-01-08") falls in. */
export function monthOf(dayKey: string): string {
  return dayKey.slice(0, 7);
}

/** The month ``by`` months on from ``month`` (back, when negative). */
export function shiftMonth(month: string, by: number): string {
  const [year, m] = month.split("-").map(Number);
  const at = new Date(Date.UTC(year, m - 1 + by, 1));
  return `${at.getUTCFullYear()}-${String(at.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** A month as the visitor reads it: "January 2027". */
export function monthLabel(month: string, locale = "en-US"): string {
  const [year, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(year, m - 1, 1)),
  );
}

/** A month's calendar: weeks of seven days, Sunday first. A day is its key
 * ("2027-01-08"), or null before the first and after the last of the month. */
export function monthWeeks(month: string): (string | null)[][] {
  const [year, m] = month.split("-").map(Number);
  const lead = new Date(Date.UTC(year, m - 1, 1)).getUTCDay();
  const length = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= length; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** The lengths open at one time, shortest first; none for a type with one
 * length. */
export function openLengths(availability: Availability, startsAt: string): number[] {
  if (!availability.type.lengths?.length) return [];
  const slot = availability.slots.find((s) => s.starts_at === startsAt);
  return [...(slot?.lengths ?? [])].sort((a, b) => a - b);
}

/** The length chosen first at a time: the type's default when it is open
 * then, else the shortest open. */
export function defaultLength(availability: Availability, open: number[]): number | undefined {
  const preferred = availability.type.lengths?.[0]?.minutes;
  return preferred !== undefined && open.includes(preferred) ? preferred : open[0];
}

/** Several types, one per length, as one type with lengths: every start
 * any of them has, in order, each with the minutes open then, shortest
 * first. The first type stands for them all (its person and time zone); its
 * length is the default. */
export function asLengths(list: Availability[]): Availability {
  const open = new Map<string, { slot: Slot; minutes: number[] }>();
  for (const availability of list) {
    for (const slot of availability.slots) {
      const at = open.get(slot.starts_at) ?? { slot, minutes: [] };
      at.minutes.push(availability.type.duration_minutes);
      open.set(slot.starts_at, at);
    }
  }
  const slots = [...open.values()]
    .sort((a, b) => Date.parse(a.slot.starts_at) - Date.parse(b.slot.starts_at))
    .map(({ slot, minutes }) => ({ ...slot, lengths: minutes.sort((a, b) => a - b) }));
  const [first] = list;
  return {
    type: { ...first.type, lengths: list.map((a) => ({ minutes: a.type.duration_minutes })) },
    slots,
  };
}

/** The option paid online by card: the first with an amount above 0. */
export function onlineOption(type: BookingType): PriceOption | undefined {
  return (type.prices ?? []).find((p) => p.amount > 0);
}

/** The option paid at the appointment: the one with amount 0. */
export function appointmentOption(type: BookingType): PriceOption | undefined {
  return (type.prices ?? []).find((p) => p.amount === 0);
}

/** The option chosen first: paying online when the type has it, else its
 * first, or none when it has no options (it books free). */
export function defaultOption(type: BookingType): PriceOption | undefined {
  return onlineOption(type) ?? (type.prices ?? [])[0];
}

/** What is due when paying at the appointment: "$43 due at the appointment",
 * the online price being what is owed. */
export function dueText(online: PriceOption): string {
  return `${formatAmount(online.amount, online.currency)} due at the appointment`;
}

/** An amount in the currency's smallest unit, as the visitor reads it. */
export function formatAmount(amount: number, currency: string, locale = "en-US"): string {
  if (amount === 0) return "Free";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: amount % 100 === 0 ? 0 : 2,
  }).format(amount / 100);
}

/** The cancellation policy in a sentence, or null when the type states none. */
export function policyText(type: BookingType): string | null {
  const hours = type.refund_notice_hours;
  if (hours === undefined) return null;
  const late = type.late_refund_percent ?? 0;
  const lateText = late === 0 ? "no refund" : `a ${late}% refund`;
  return `Cancel at least ${hours} hours ahead for a full refund; with less notice, ${lateText}.`;
}

/** A length as the visitor reads it: "29 minutes". */
export function lengthLabel(minutes: number): string {
  return `${minutes} minutes`;
}

/** How long the type's bookings last, as the visitor reads it: "60 minutes",
 * or "14, 29 or 44 minutes" for a type with lengths. */
export function lengthsText(type: BookingType): string {
  const all = (type.lengths ?? []).map((l) => l.minutes).sort((a, b) => a - b);
  if (all.length < 2) return lengthLabel(type.duration_minutes);
  return `${all.slice(0, -1).join(", ")} or ${all[all.length - 1]} minutes`;
}

/** The booking request's body; the length, the option and the payment only
 * when there are some. */
export function bookingBody(input: {
  startsAt: string;
  name: string;
  email: string;
  turnstileToken: string;
  minutes?: number;
  optionId?: string;
  paymentIntentId?: string;
}): Record<string, string | number> {
  const body: Record<string, string | number> = {
    starts_at: input.startsAt,
    name: input.name.trim(),
    email: input.email.trim(),
    turnstile_token: input.turnstileToken,
  };
  if (input.minutes !== undefined) body.minutes = input.minutes;
  if (input.optionId) body.option_id = input.optionId;
  if (input.paymentIntentId) body.payment_intent_id = input.paymentIntentId;
  return body;
}

/** What the visitor is told when a booking is refused, by the API's error code. */
export function bookingError(status: number, code?: string): string {
  if (status === 409 || code === "slot_taken") {
    return "That time was just taken. Pick another one.";
  }
  if (code === "challenge_failed") return "The spam check did not pass. Try again.";
  if (code === "invalid_length") return "That length is not offered. Pick another one.";
  if (status === 402 || code === "payment_not_authorized") {
    return "The card was not approved for this booking. Check it and try again.";
  }
  if (status === 422) return "Check your name, email and the time chosen, then try again.";
  return "The booking could not be made just now. Try again in a moment, or use the contact page.";
}

function apiError(body: unknown): string | undefined {
  if (body && typeof body === "object" && "error" in body) {
    const error = (body as { error?: { code?: unknown } }).error;
    if (error && typeof error.code === "string") return error.code;
  }
  return undefined;
}

/** A type's open times. Throws with a visitor-facing message on failure. */
export async function fetchAvailability(
  apiBase: string,
  typeId: string,
  fetcher: typeof fetch = fetch,
): Promise<Availability> {
  const base = apiBase.replace(/\/$/, "");
  const failed = new Error("Open times could not be loaded just now. Try again in a moment.");
  let res: Response;
  try {
    res = await fetcher(`${base}/v1/booking/types/${encodeURIComponent(typeId)}/availability`, {
      headers: { accept: "application/json" },
    });
  } catch {
    throw failed;
  }
  if (!res.ok) throw failed;
  return (await res.json()).data as Availability;
}

export type BookResult =
  | { ok: true; bookingId: string; startsAt: string; endsAt: string }
  | { ok: false; status: number; message: string };

/** Book one open time. Never throws for a refusal: it says why instead. */
export async function book(
  apiBase: string,
  typeId: string,
  body: Record<string, string | number>,
  fetcher: typeof fetch = fetch,
): Promise<BookResult> {
  const base = apiBase.replace(/\/$/, "");
  let res: Response;
  try {
    res = await fetcher(`${base}/v1/booking/types/${encodeURIComponent(typeId)}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, message: bookingError(0) };
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) return { ok: false, status: res.status, message: bookingError(res.status, apiError(json)) };
  const data = json.data;
  return { ok: true, bookingId: data.booking_id, startsAt: data.starts_at, endsAt: data.ends_at };
}

export type PaymentResult =
  | {
      ok: true;
      paymentIntentId: string;
      clientSecret: string;
      publishableKey: string;
      amount: number;
      currency: string;
    }
  | { ok: false; message: string };

/** Open a card payment for a paid option: the card is held, not charged,
 * until the booking is made. Never throws: it says why instead. */
export async function startPayment(
  apiBase: string,
  typeId: string,
  optionId: string,
  startsAt: string,
  fetcher: typeof fetch = fetch,
): Promise<PaymentResult> {
  const base = apiBase.replace(/\/$/, "");
  const failed = { ok: false as const, message: "Card payment could not be started just now. Try again in a moment." };
  let res: Response;
  try {
    res = await fetcher(`${base}/v1/booking/types/${encodeURIComponent(typeId)}/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({ option_id: optionId, starts_at: startsAt }),
    });
  } catch {
    return failed;
  }
  if (!res.ok) return failed;
  const data = (await res.json()).data;
  return {
    ok: true,
    paymentIntentId: data.payment_intent_id,
    clientSecret: data.client_secret,
    publishableKey: data.publishable_key,
    amount: data.amount,
    currency: data.currency,
  };
}
