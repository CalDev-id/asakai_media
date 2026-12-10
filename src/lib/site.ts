export type Locale = "id" | "en";
export type CategoryId = "anime" | "manga" | "gaming" | "vtuber" | "culture";

export const locales: Locale[] = ["id", "en"];

export const categories: {
  id: CategoryId;
  number: string;
  name: Record<Locale, string>;
  description: Record<Locale, string>;
}[] = [
  {
    id: "anime",
    number: "01",
    name: { id: "Anime", en: "Anime" },
    description: {
      id: "Kabar, ulasan, musim terbaru, dan cerita dari dunia anime.",
      en: "News, reviews, seasonal releases, and stories from anime.",
    },
  },
  {
    id: "manga",
    number: "02",
    name: { id: "Manga", en: "Manga" },
    description: {
      id: "Manga, manhwa, light novel, dan karya kreator Jepang.",
      en: "Manga, manhwa, light novels, and Japanese creators.",
    },
  },
  {
    id: "gaming",
    number: "03",
    name: { id: "Gaming", en: "Gaming" },
    description: {
      id: "Game Jepang, JRPG, mobile game, dan budaya gaming.",
      en: "Japanese games, JRPGs, mobile games, and gaming culture.",
    },
  },
  {
    id: "vtuber",
    number: "04",
    name: { id: "VTuber", en: "VTuber" },
    description: {
      id: "Kreator virtual, agensi, komunitas, dan streaming.",
      en: "Virtual creators, agencies, communities, and streaming.",
    },
  },
  {
    id: "culture",
    number: "05",
    name: { id: "Budaya Jepang", en: "Japanese Culture" },
    description: {
      id: "Musik, film, event, tren, dan pop culture Jepang.",
      en: "Music, film, events, trends, and Japanese pop culture.",
    },
  },
];

export function getCategory(id: string) {
  return categories.find((category) => category.id === id);
}

export const siteName = "ASAKAI MEDIA";
