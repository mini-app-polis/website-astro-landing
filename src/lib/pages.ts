// The content of an unlisted page, read from the API in the browser
// (GET /v1/pages/{page}): its text and its ordered links. The owner changes it
// in the API, so the page changes with no rebuild or redeploy.

/** One link a page lists. */
export interface PageLink {
  label: string;
  url: string;
}

/** A page's content as the API answers it. */
export interface PageContent {
  page: string;
  text: string;
  links: PageLink[];
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** The page's route on the API. */
export function pageUrl(apiBase: string, page: string): string {
  return `${apiBase.replace(/\/+$/, "")}/v1/pages/${encodeURIComponent(page)}`;
}

/**
 * The page's content, or null when it cannot be read (no API configured, a
 * failed request, an answer without the envelope). A link that is not https,
 * or has no label, is left out, so a bad edit never shows a broken link.
 */
export async function fetchPage(
  apiBase: string,
  page: string,
  fetcher: Fetcher = fetch,
): Promise<PageContent | null> {
  if (!apiBase || !page) return null;
  let body: unknown;
  try {
    const res = await fetcher(pageUrl(apiBase, page), { headers: { accept: "application/json" } });
    if (!res.ok) return null;
    body = await res.json();
  } catch {
    return null;
  }
  const data = (body as { data?: Partial<PageContent> } | null)?.data;
  if (!data || typeof data !== "object") return null;
  return {
    page: typeof data.page === "string" ? data.page : page,
    text: typeof data.text === "string" ? data.text : "",
    links: Array.isArray(data.links) ? data.links.filter(isLink) : [],
  };
}

function isLink(value: unknown): value is PageLink {
  const link = value as PageLink | null;
  return (
    !!link &&
    typeof link.label === "string" &&
    link.label.trim() !== "" &&
    typeof link.url === "string" &&
    /^https:\/\/\S+$/.test(link.url)
  );
}

/** The text's paragraphs: split on blank lines, trimmed, empty ones dropped. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
}
