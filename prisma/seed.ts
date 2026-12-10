import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed Asakai Media.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  }),
});

const categories = [
  {
    key: "anime",
    translations: [
      { locale: "id" as const, name: "Anime", slug: "anime", description: "Kabar, ulasan, musim terbaru, dan cerita dari dunia anime." },
      { locale: "en" as const, name: "Anime", slug: "anime", description: "News, reviews, seasonal releases, and stories from anime." },
    ],
  },
  {
    key: "manga",
    translations: [
      { locale: "id" as const, name: "Manga", slug: "manga", description: "Manga, manhwa, light novel, dan karya kreator Jepang." },
      { locale: "en" as const, name: "Manga", slug: "manga", description: "Manga, manhwa, light novels, and Japanese creators." },
    ],
  },
  {
    key: "gaming",
    translations: [
      { locale: "id" as const, name: "Gaming", slug: "gaming", description: "Game Jepang, JRPG, mobile game, dan budaya gaming." },
      { locale: "en" as const, name: "Gaming", slug: "gaming", description: "Japanese games, JRPGs, mobile games, and gaming culture." },
    ],
  },
  {
    key: "vtuber",
    translations: [
      { locale: "id" as const, name: "VTuber", slug: "vtuber", description: "Kreator virtual, agensi, komunitas, dan streaming." },
      { locale: "en" as const, name: "VTuber", slug: "vtuber", description: "Virtual creators, agencies, communities, and streaming." },
    ],
  },
  {
    key: "culture",
    translations: [
      { locale: "id" as const, name: "Budaya Jepang", slug: "culture", description: "Musik, film, event, tren, dan pop culture Jepang." },
      { locale: "en" as const, name: "Japanese Culture", slug: "culture", description: "Music, film, events, trends, and Japanese pop culture." },
    ],
  },
];

async function main() {
  for (const item of categories) {
    const category = await prisma.category.upsert({
      where: { key: item.key },
      update: {},
      create: { key: item.key },
    });

    for (const translation of item.translations) {
      await prisma.categoryTranslation.upsert({
        where: {
          categoryId_locale: {
            categoryId: category.id,
            locale: translation.locale,
          },
        },
        update: {
          name: translation.name,
          slug: translation.slug,
          description: translation.description,
        },
        create: {
          categoryId: category.id,
          locale: translation.locale,
          name: translation.name,
          slug: translation.slug,
          description: translation.description,
        },
      });
    }
  }

  console.log("Seeded 5 categories with Indonesian and English translations. No admin or article records were created.");
}

main()
  .catch((error) => {
    console.error("Asakai Media seed failed:", error instanceof Error ? error.message : "unknown error");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
