// Each unlisted page's own address: libby.kaianolevine.com and
// links.kaianolevine.com serve the site's /libby and /links at their root.
// Every other host, and every other path, is served as built.

/** The page a host serves at its root, or null for the site's own. */
export function pageForHost(host) {
  const name = (host ?? "").toLowerCase().split(":")[0];
  if (name === "libby.kaianolevine.com") return "/libby/";
  if (name === "links.kaianolevine.com") return "/links/";
  return null;
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const page = pageForHost(url.host);
  if (page && url.pathname === "/") {
    return context.env.ASSETS.fetch(new Request(new URL(page, url), context.request));
  }
  return context.next();
}
