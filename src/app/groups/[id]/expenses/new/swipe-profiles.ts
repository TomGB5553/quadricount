import type { Locale } from "@/lib/i18n/dictionaries";

// Made-up "dating profile" lines for the hidden swipe mode. They land on real
// people at random, so keep them harmless and free of gendered words.
const BIOS: Record<Locale, string>[] = [
  { fr: "Aime la raclette et les longues additions", en: "Into raclette and long bills" },
  { fr: "Rembourse toujours « demain »", en: "Always pays back “tomorrow”" },
  { fr: "« J'ai juste pris une salade »", en: "“I only had a salad”" },
  { fr: "A oublié sa carte. Encore.", en: "Forgot their card. Again." },
  { fr: "Cherche quelqu'un pour partager un dessert", en: "Looking for someone to split dessert" },
  { fr: "Arrondit toujours au centime près", en: "Rounds to the nearest cent" },
  { fr: "Prend le petit-déj très au sérieux", en: "Takes breakfast very seriously" },
  { fr: "Pioche dans toutes les assiettes", en: "Eats off everyone's plate" },
  { fr: "Connaît le prix du beurre par cœur", en: "Knows the price of butter by heart" },
  { fr: "« Je te fais un virement ce soir »", en: "“I'll send it tonight”" },
  { fr: "Garde tous les tickets de caisse", en: "Keeps every single receipt" },
  { fr: "Dit « on fait moitié-moitié ? » au premier rendez-vous", en: "Says “shall we split it?” on first dates" },
  { fr: "Son langage de l'amour : payer sa part", en: "Love language: paying their share" },
  { fr: "Fan de courses faites avec le ventre vide", en: "Loves grocery shopping while hungry" },
];

const COLORS = [
  ["#ff7a59", "#d6336c"],
  ["#f59f00", "#e8590c"],
  ["#4dabf7", "#5f3dc4"],
  ["#38d9a9", "#1971c2"],
  ["#f783ac", "#9c36b5"],
  ["#74b816", "#0b7285"],
];

export type Profile = { bio: string; match: number; from: string; to: string };

// One profile per person, a different bio for each while there are enough.
export function makeProfiles(count: number, locale: Locale): Profile[] {
  const order = BIOS.map((b) => ({ b, r: Math.random() })).sort((x, y) => x.r - y.r);
  return Array.from({ length: count }, (_, i) => {
    const [from, to] = COLORS[i % COLORS.length];
    return {
      bio: order[i % order.length].b[locale],
      match: 70 + Math.floor(Math.random() * 30),
      from,
      to,
    };
  });
}
