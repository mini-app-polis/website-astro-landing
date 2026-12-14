// The two places this page sends people. The page renders these and the
// tests check them, so a destination changes here and nowhere else.

export interface Destination {
  /** Which count of the eight it lands on, shown as the card's label. */
  count: 1 | 5;
  title: string;
  description: string;
  href: string;
  /** The card's accent: the colour of the site it opens. */
  accent: "software" | "wcs";
}

export const destinations: readonly Destination[] = [
  {
    count: 1,
    title: "Software Engineering",
    description: "Data pipelines, automation systems and AI-integrated APIs.",
    href: "https://software.kaianolevine.com/",
    accent: "software",
  },
  {
    count: 5,
    title: "West Coast Swing",
    description: "DJ set history, private lessons, and where to find me next.",
    href: "https://wcs.kaianolevine.com/",
    accent: "wcs",
  },
];

/** The address shown under a card: the host, without scheme or slash. */
export function displayHost(href: string): string {
  return new URL(href).host;
}

export const githubUrl = "https://github.com/kaianolevine";
