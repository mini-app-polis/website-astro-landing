// The built site in a real browser: `astro preview` serves dist/ (built
// against a stub API by `npm run test:browser`), and each page has the API
// Turnstile and Stripe.js stubbed in the browser, so nothing is booked, no
// challenge is solved and no card is charged.
//
// The browser is Chrome: CHROME_PATH if set, else the installed Chrome. It
// runs in Chicago's time zone, so the visitor's own zone is known.

import { execFileSync, spawn } from "node:child_process";
import { chromium } from "playwright-core";

export const API = "https://api.e2e.test";

// Stands in for Turnstile: a widget the form renders hands over a token.
const FAKE_TURNSTILE = `
  window.turnstile = {
    render(el, opts) { setTimeout(() => opts.callback("e2e-token"), 0); return "w1"; },
    reset() {},
    remove() {},
  };
`;

// Stands in for Stripe.js: a card field that mounts, and a payment that
// Stripe holds for capture, as a card it approved.
const FAKE_STRIPE = `
  window.Stripe = (key) => ({
    elements: () => ({
      create: () => ({
        mount(el) { el.textContent = "Card field (" + key + ")"; },
        destroy() {},
      }),
    }),
    confirmPayment: async () => ({ paymentIntent: { id: "pi_1", status: "requires_capture" } }),
  });
`;

// `astro preview` runs as one background server per checkout, whatever port
// a second start asks for, so every file uses this one and stops it after.
const PORT = 4331;

/** Start the preview server and Chrome; returns { open, close }. */
export async function start() {
  const site = `http://localhost:${PORT}`;
  const server = spawn("npx", ["astro", "preview", "--port", String(PORT)], { stdio: "ignore" });
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(site)).ok) break;
    } catch {}
    if (i > 100) throw new Error(`${site} did not come up`);
    await new Promise((r) => setTimeout(r, 200));
  }
  const browser = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
  );

  /**
   * Open `path` with the API answering by `routes`: a function of
   * (method, path, body) returning [status, json]. Returns the page and the
   * requests the page sent ({ method, path, body }).
   */
  async function open(path, routes) {
    const context = await browser.newContext({ timezoneId: "America/Chicago" });
    const page = await context.newPage();
    const sent = [];
    await page.route("https://challenges.cloudflare.com/**", (route) =>
      route.fulfill({ contentType: "text/javascript", body: FAKE_TURNSTILE }),
    );
    await page.route("https://js.stripe.com/**", (route) =>
      route.fulfill({ contentType: "text/javascript", body: FAKE_STRIPE }),
    );
    await page.route(`${API}/**`, async (route) => {
      const request = route.request();
      const json = (status, body) =>
        route.fulfill({
          status,
          contentType: "application/json",
          headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
          body: JSON.stringify(body),
        });
      if (request.method() === "OPTIONS") return json(204, {});
      const url = new URL(request.url());
      const body = request.postData() ? JSON.parse(request.postData()) : null;
      sent.push({ method: request.method(), path: url.pathname, body });
      return json(...routes(request.method(), url.pathname, body));
    });
    await page.goto(`${site}${path}`);
    return { page, sent };
  }

  async function close() {
    await browser.close();
    server.kill();
    execFileSync("npx", ["astro", "preview", "stop"], { stdio: "ignore" });
  }

  return { open, close };
}
