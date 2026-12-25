// ─── "What's new" announcements ─────────────────────────────────────────────
// Each entry becomes a popup with one slide per feature, shown once to every
// signed-in user whose account last dismissed the popup before `publishedAt`.
//
// Workflow (see CLAUDE.md, "What's new popups"):
//   1. A new feature ships → add an entry here with status "draft", and a demo
//      for it in src/components/WhatsNewDemos.tsx.
//   2. Preview it at /whats-new/<id> (drafts only open in dev, not on Vercel).
//   3. Once approved, flip status to "live" and set publishedAt to the release
//      date. Users see it on their next visit.
//
// Newest entries go at the TOP of the list.

import type { DemoId } from "@/components/WhatsNewDemos";

export type LocalizedText = { en: string; fr: string };

export type WhatsNewSlide = {
  title: LocalizedText; // the feature's name, 2–4 words
  // Animated mini-screen showing the feature step by step (a finger taps
  // through the real UI). One caption per demo step, 2–6 words each.
  demo: DemoId;
  steps: LocalizedText[];
  // "Essayer" button. `{group}` is replaced by the user's most recent group;
  // the button is hidden if they have none.
  cta?: { href: string; label?: LocalizedText };
};

export type Announcement = {
  id: string; // short kebab-case slug, used in the preview URL
  status: "draft" | "live";
  publishedAt: string; // ISO date; users who dismissed the popup before this see it
  slides: WhatsNewSlide[];
};

export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: "exact-amounts",
    status: "live",
    publishedAt: "2026-12-25T23:04:00Z",
    slides: [
      {
        title: { en: "Exact amounts, faster", fr: "Montants exacts, plus vite" },
        demo: "exact",
        steps: [
          { en: "Under Split, choose Exact", fr: "Dans Répartition, choisis Exact" },
          { en: "Type an amount", fr: "Tape un montant" },
          { en: "Tap everyone who owes it", fr: "Touche tous ceux qui le doivent" },
          { en: "Type the next one, tap again", fr: "Tape le suivant, touche encore" },
          { en: "Reuse an amount in one tap", fr: "Réutilise un montant d'un geste" },
          { en: "Green: everything is shared out", fr: "Vert : tout est réparti" },
        ],
        cta: { href: "/groups/{group}/expenses/new" },
      },
    ],
  },
  {
    id: "amount-calculator",
    status: "live",
    publishedAt: "2026-12-25T13:57:00Z",
    slides: [
      {
        title: { en: "Quick sums", fr: "Calculs rapides" },
        demo: "calc",
        steps: [
          { en: "Tap +", fr: "Appuie sur +" },
          { en: "Type 20, then the small +", fr: "Tape 20, puis le petit +" },
          { en: "Type 30, then carry on", fr: "Tape 30, puis continue" },
          { en: "The total fills itself in", fr: "Le total se calcule tout seul" },
        ],
        cta: { href: "/groups/{group}/expenses/new" },
      },
    ],
  },
  {
    id: "gifts-and-recurring",
    status: "live",
    publishedAt: "2026-12-17T14:15:00Z",
    slides: [
      {
        title: { en: "Group gifts", fr: "Cadeaux à plusieurs" },
        demo: "gift",
        steps: [
          { en: "Tap +", fr: "Appuie sur +" },
          { en: "Choose 🎁 Gift", fr: "Choisis 🎁 Cadeau" },
          { en: "Pick who it's for: it's secret", fr: "Choisis pour qui : c'est secret" },
          { en: "Everyone picks a budget, privately", fr: "Chacun choisit son budget, en privé" },
          { en: "One buys, the others pay back", fr: "Un achète, les autres remboursent" },
        ],
        cta: { href: "/groups/{group}/expenses/new?mode=gift" },
      },
      {
        title: { en: "Recurring expenses", fr: "Dépenses récurrentes" },
        demo: "recurring",
        steps: [
          { en: "Tap +", fr: "Appuie sur +" },
          { en: "Open Repeat", fr: "Ouvre Répéter" },
          { en: "Pick how often", fr: "Choisis la fréquence" },
          { en: "It adds itself every month", fr: "Elle s'ajoute toute seule chaque mois" },
        ],
        cta: { href: "/groups/{group}/expenses/new" },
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
