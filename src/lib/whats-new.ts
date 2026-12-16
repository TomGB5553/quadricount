// ─── "What's new" announcements ─────────────────────────────────────────────
// Each entry becomes a popup with a few swipeable slides, shown once to every
// signed-in user whose account last dismissed the popup before `publishedAt`.
//
// Workflow (see CLAUDE.md, "What's new popups"):
//   1. A new feature ships → add an entry here with status "draft".
//   2. Preview it at /whats-new/<id> (drafts only open in dev, not on Vercel).
//   3. Once approved, flip status to "live" and set publishedAt to the release
//      date. Users see it on their next visit.
//
// Newest entries go at the TOP of the list.

export type LocalizedText = { en: string; fr: string };

export type WhatsNewSlide = {
  // An emoji (shown big in a tile) or an image path under /public, e.g. "/jean-claude-owed.png"
  art: string;
  title: LocalizedText;
  body: LocalizedText; // ONE short line (≈ 10 words max): nobody reads paragraphs
  // Where to find it, shown as a small chip, e.g. "+ › 🎁 Cadeau". Use real button labels.
  hint?: LocalizedText;
};

export type Announcement = {
  id: string; // short kebab-case slug, used in the preview URL
  status: "draft" | "live";
  publishedAt: string; // ISO date; users who dismissed the popup before this see it
  slides: WhatsNewSlide[];
  // Optional "Try it" button on the last slide. Leave out for features that
  // live inside a group (there's no single page to send everyone to).
  cta?: { href: string; label: LocalizedText };
};

export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: "gifts-and-recurring",
    status: "live",
    publishedAt: "2026-12-16",
    slides: [
      {
        art: "🎁",
        title: { en: "Group gifts", fr: "Cadeaux à plusieurs" },
        body: {
          en: "A secret group to chip in together.",
          fr: "Un groupe secret pour cotiser ensemble.",
        },
        hint: { en: "+ › 🎁 Gift", fr: "+ › 🎁 Cadeau" },
      },
      {
        art: "🔁",
        title: { en: "Recurring expenses", fr: "Dépenses récurrentes" },
        body: {
          en: "Rent, subscriptions: added automatically.",
          fr: "Loyer, abonnements : ajoutés tout seuls.",
        },
        hint: { en: "+ › Repeat", fr: "+ › Répéter" },
      },
    ],
  },
];

// Live announcements this user hasn't dismissed yet, oldest first (so slides
// read in the order features shipped).
export function pendingAnnouncements(seenAt: string | Date): Announcement[] {
  const seen = new Date(seenAt).getTime();
  return ANNOUNCEMENTS.filter(
    (a) => a.status === "live" && new Date(a.publishedAt).getTime() > seen,
  ).reverse();
}

export function findAnnouncement(id: string): Announcement | undefined {
  return ANNOUNCEMENTS.find((a) => a.id === id);
}
