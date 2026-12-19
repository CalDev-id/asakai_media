import { getCategory, type CategoryId, type Locale } from "@/lib/site";

export type ArticleSection = {
  heading: string;
  paragraphs: string[];
};

export type EditorialArticle = {
  slug: string;
  categoryId: CategoryId;
  readMinutes: number;
  symbol: string;
  featured?: boolean;
  title: Record<Locale, string>;
  excerpt: Record<Locale, string>;
  sections: Record<Locale, ArticleSection[]>;
};

export const articles: EditorialArticle[] = [
  {
    slug: "menikmati-anime-musiman",
    categoryId: "anime",
    readMinutes: 4,
    symbol: "ア",
    featured: true,
    title: {
      id: "Menikmati anime musiman tanpa harus mengikuti semuanya",
      en: "Enjoying seasonal anime without watching everything",
    },
    excerpt: {
      id: "Cara sederhana memilih tontonan, mengatur waktu, dan menikmati percakapan komunitas tanpa merasa tertinggal.",
      en: "A simple way to choose what to watch, manage your time, and enjoy community conversations without feeling left behind.",
    },
    sections: {
      id: [
        {
          heading: "Mulai dari genre yang benar-benar kamu sukai",
          paragraphs: [
            "Daftar tayangan baru bisa terasa panjang. Daripada mencoba mengikuti semuanya, mulailah dari genre, tema, atau kreator yang memang menarik perhatianmu.",
            "Sinopsis dan trailer dapat membantu memberi gambaran awal. Anggap keduanya sebagai bahan pertimbangan, bukan kewajiban untuk langsung menonton.",
          ],
        },
        {
          heading: "Buat daftar pendek yang realistis",
          paragraphs: [
            "Pilih beberapa judul sebagai prioritas, lalu sisakan ruang untuk menemukan sesuatu secara spontan. Jadwal menonton seharusnya menyesuaikan kehidupan sehari-hari, bukan sebaliknya.",
            "Tidak masalah berhenti menonton sebuah serial jika ceritanya ternyata tidak cocok. Waktu luang adalah bagian dari pengalaman menikmati hiburan.",
          ],
        },
        {
          heading: "Nikmati komunitas tanpa tekanan",
          paragraphs: [
            "Diskusi, fan art, dan rekomendasi dapat memperkaya pengalaman. Jika belum menonton sebuah judul, gunakan fitur penyaring spoiler atau sampaikan batasanmu dengan jelas.",
            "Pada akhirnya, pengalaman menonton yang menyenangkan lebih penting daripada menyelesaikan daftar tontonan paling panjang.",
          ],
        },
      ],
      en: [
        {
          heading: "Start with genres you genuinely enjoy",
          paragraphs: [
            "A seasonal watchlist can feel endless. Instead of trying to follow everything, begin with genres, themes, or creators that already interest you.",
            "Synopsis pages and trailers can help you decide. Treat them as helpful context, not an obligation to start watching immediately.",
          ],
        },
        {
          heading: "Keep a realistic shortlist",
          paragraphs: [
            "Choose a few priority titles and leave room for spontaneous discoveries. Your watch schedule should fit your everyday life, not compete with it.",
            "It is perfectly fine to stop a series when it is not your kind of story. Free time is part of enjoying entertainment.",
          ],
        },
        {
          heading: "Enjoy the community without pressure",
          paragraphs: [
            "Discussions, fan art, and recommendations can enrich the experience. If you have not watched a title yet, use spoiler filters or communicate your boundaries.",
            "A satisfying viewing experience matters more than completing the longest watchlist.",
          ],
        },
      ],
    },
  },
  {
    slug: "dunia-dalam-jrpg",
    categoryId: "gaming",
    readMinutes: 5,
    symbol: "RPG",
    title: {
      id: "Mengapa dunia dalam JRPG terasa begitu hidup?",
      en: "What makes a JRPG world feel alive?",
    },
    excerpt: {
      id: "Dari kota kecil hingga perjalanan panjang, detail lingkungan dapat membuat sebuah dunia game terasa lebih dekat.",
      en: "From small towns to long journeys, environmental details can make a game world feel more personal.",
    },
    sections: {
      id: [
        {
          heading: "Lingkungan yang punya karakter",
          paragraphs: [
            "Dunia game terasa lebih meyakinkan ketika setiap tempat memiliki identitas visual dan suasana sendiri. Bentuk bangunan, tata ruang, musik, dan aktivitas kecil dapat membantu pemain mengenali sebuah lokasi.",
          ],
        },
        {
          heading: "Cerita tidak selalu berada di dialog utama",
          paragraphs: [
            "Percakapan singkat dengan karakter pendukung, benda yang ditemukan di perjalanan, atau perubahan suasana sebuah tempat dapat memberi konteks tambahan tanpa harus menghentikan permainan.",
          ],
        },
        {
          heading: "Ruang untuk dijelajahi",
          paragraphs: [
            "Rasa ingin tahu tumbuh ketika pemain diberi kesempatan untuk menyimpang dari jalur utama. Jalan kecil, sudut tersembunyi, dan tempat yang tampak biasa dapat menjadi alasan untuk terus menjelajah.",
          ],
        },
      ],
      en: [
        {
          heading: "Places with a distinct personality",
          paragraphs: [
            "A game world feels more convincing when each location has its own visual identity and atmosphere. Architecture, layout, music, and small activities help players recognize a place.",
          ],
        },
        {
          heading: "Stories beyond the main dialogue",
          paragraphs: [
            "Short conversations with supporting characters, objects found along the way, or changes in a location can add context without interrupting the flow of play.",
          ],
        },
        {
          heading: "Room to explore",
          paragraphs: [
            "Curiosity grows when players can step away from the main path. Side streets, hidden corners, and ordinary-looking places can become reasons to keep exploring.",
          ],
        },
      ],
    },
  },
  {
    slug: "bahasa-visual-manga",
    categoryId: "manga",
    readMinutes: 4,
    symbol: "漫",
    title: {
      id: "Membaca bahasa visual dalam sebuah panel manga",
      en: "Reading the visual language of a manga panel",
    },
    excerpt: {
      id: "Komposisi, jeda, ekspresi, dan arah pandang bekerja bersama untuk membangun ritme sebuah cerita.",
      en: "Composition, pauses, expressions, and visual direction work together to shape a story's rhythm.",
    },
    sections: {
      id: [
        {
          heading: "Panel mengatur ritme",
          paragraphs: [
            "Ukuran dan susunan panel dapat mempercepat atau memperlambat pengalaman membaca. Panel lebar sering memberi ruang untuk suasana, sementara rangkaian panel kecil dapat membangun gerak dan ketegangan.",
          ],
        },
        {
          heading: "Ekspresi menyampaikan lebih dari dialog",
          paragraphs: [
            "Arah mata, bahasa tubuh, dan detail latar dapat memperlihatkan emosi yang tidak diucapkan secara langsung. Pembaca diajak menyusun makna dari petunjuk visual.",
          ],
        },
        {
          heading: "Jeda juga bagian dari cerita",
          paragraphs: [
            "Ruang kosong dan panel tanpa dialog bukan berarti tidak ada informasi. Keduanya dapat memberi waktu bagi pembaca untuk merasakan momen sebelum cerita bergerak lagi.",
          ],
        },
      ],
      en: [
        {
          heading: "Panels shape the rhythm",
          paragraphs: [
            "Panel size and arrangement can speed up or slow down the reading experience. A wide panel may create atmosphere, while a sequence of smaller panels can build movement and tension.",
          ],
        },
        {
          heading: "Expressions say more than dialogue",
          paragraphs: [
            "Eye direction, body language, and background details can reveal emotions that are never spoken aloud. Readers assemble meaning from visual clues.",
          ],
        },
        {
          heading: "Pauses are part of the story",
          paragraphs: [
            "Empty space and dialogue-free panels are not empty of meaning. They give readers time to sit with a moment before the story moves forward.",
          ],
        },
      ],
    },
  },
  {
    slug: "vtuber-dan-komunitas",
    categoryId: "vtuber",
    readMinutes: 5,
    symbol: "LIVE",
    title: {
      id: "Kedekatan kreator virtual dan komunitas penontonnya",
      en: "The connection between virtual creators and their communities",
    },
    excerpt: {
      id: "Identitas visual hanyalah awal; interaksi, konsistensi, dan rasa memiliki ikut membentuk pengalaman komunitas.",
      en: "Visual identity is only the beginning; interaction, consistency, and belonging also shape a community experience.",
    },
    sections: {
      id: [
        {
          heading: "Karakter sebagai pintu masuk",
          paragraphs: [
            "Avatar memberi identitas visual yang mudah dikenali. Desain, suara, dan persona dapat menjadi titik awal bagi penonton untuk memahami karakter seorang kreator.",
          ],
        },
        {
          heading: "Interaksi membangun kebiasaan",
          paragraphs: [
            "Sesi siaran, obrolan, karya penggemar, dan kegiatan komunitas menciptakan ruang untuk bertemu secara berulang. Pola interaksi yang sehat membantu penonton merasa terhubung tanpa menghapus batas pribadi.",
          ],
        },
        {
          heading: "Komunitas yang saling menghargai",
          paragraphs: [
            "Moderasi, aturan yang jelas, dan sikap saling menghormati penting bagi kreator maupun penonton. Komunitas yang baik memberi ruang untuk berpartisipasi sekaligus menjaga kenyamanan anggotanya.",
          ],
        },
      ],
      en: [
        {
          heading: "A character as an introduction",
          paragraphs: [
            "An avatar provides a recognizable visual identity. Design, voice, and persona can be the first clues viewers use to understand a creator.",
          ],
        },
        {
          heading: "Interaction creates shared routines",
          paragraphs: [
            "Streams, chats, fan works, and community activities create recurring spaces to meet. Healthy interaction helps viewers feel connected while preserving personal boundaries.",
          ],
        },
        {
          heading: "A community built on respect",
          paragraphs: [
            "Moderation, clear rules, and mutual respect matter to creators and viewers alike. A good community makes participation welcoming while protecting its members.",
          ],
        },
      ],
    },
  },
  {
    slug: "budaya-pop-jepang-sehari-hari",
    categoryId: "culture",
    readMinutes: 4,
    symbol: "日",
    title: {
      id: "Menemukan budaya pop Jepang dalam keseharian",
      en: "Finding Japanese pop culture in everyday life",
    },
    excerpt: {
      id: "Musik, desain, makanan, permainan, dan cerita dapat menjadi cara berbeda untuk mengenal sebuah budaya.",
      en: "Music, design, food, games, and stories offer different ways to explore a culture.",
    },
    sections: {
      id: [
        {
          heading: "Mulai dari hal yang kamu nikmati",
          paragraphs: [
            "Ketertarikan terhadap budaya pop sering tumbuh dari satu karya atau pengalaman. Musik, film, permainan, dan ilustrasi dapat menjadi pintu masuk untuk mencari tahu lebih jauh.",
          ],
        },
        {
          heading: "Lihat konteks di balik karya",
          paragraphs: [
            "Mengenal latar penciptaan, istilah, atau referensi yang digunakan sebuah karya dapat menambah pemahaman. Penting juga membedakan representasi fiksi dari kehidupan sehari-hari masyarakat.",
          ],
        },
        {
          heading: "Tetap terbuka pada banyak perspektif",
          paragraphs: [
            "Tidak ada satu karya yang dapat mewakili seluruh budaya. Membaca, menonton, dan mendengarkan berbagai perspektif membantu membangun apresiasi yang lebih luas.",
          ],
        },
      ],
      en: [
        {
          heading: "Begin with what you enjoy",
          paragraphs: [
            "Interest in pop culture often grows from a single work or experience. Music, films, games, and illustration can all become starting points for learning more.",
          ],
        },
        {
          heading: "Look at the context behind a work",
          paragraphs: [
            "Learning about a work's background, terminology, or references can deepen understanding. It is also important to distinguish fictional representation from everyday life.",
          ],
        },
        {
          heading: "Stay open to different perspectives",
          paragraphs: [
            "No single work can represent an entire culture. Exploring different perspectives helps build a broader appreciation.",
          ],
        },
      ],
    },
  },
];

export function getArticle(slug: string) {
  return articles.find((article) => article.slug === slug);
}

export function getArticlesByCategory(categoryId: CategoryId) {
  return articles.filter((article) => article.categoryId === categoryId);
}

export function searchArticles(query: string, locale: Locale) {
  const normalized = query.trim().toLocaleLowerCase(locale);
  if (!normalized) return [];
  return articles.filter((article) => {
    const title = article.title[locale].toLocaleLowerCase(locale);
    const excerpt = article.excerpt[locale].toLocaleLowerCase(locale);
    return title.includes(normalized) || excerpt.includes(normalized);
  });
}


export type ArticleSource = {
  label: string;
  url: string;
};

export type PublicArticle = {
  slug: string;
  categoryId: CategoryId;
  categoryName: string;
  readMinutes: number;
  symbol: string;
  featured: boolean;
  title: string;
  excerpt: string;
  seoTitle?: string;
  metaDescription?: string;
  sections: ArticleSection[];
  contentJson?: unknown;
  featuredImageUrl?: string;
  featuredImageAlt?: string;
  isSample: boolean;
  sources: ArticleSource[];
  authorName: string;
  isNews?: boolean;
  publishedAt?: string;
  updatedAt?: string;
};

export type PublicArticleSummary = Pick<
  PublicArticle,
  | "slug"
  | "categoryId"
  | "categoryName"
  | "readMinutes"
  | "symbol"
  | "featured"
  | "title"
  | "excerpt"
  | "featuredImageUrl"
  | "featuredImageAlt"
  | "isSample"
  | "publishedAt"
  | "updatedAt"
>;

const sampleSymbols: Record<CategoryId, string> = {
  anime: "ア",
  manga: "漫",
  gaming: "RPG",
  vtuber: "LIVE",
  culture: "日",
};

export function toSamplePublicArticle(article: EditorialArticle, locale: Locale): PublicArticle {
  const category = getCategory(article.categoryId);
  return {
    slug: article.slug,
    categoryId: article.categoryId,
    categoryName: category?.name[locale] ?? "Editorial",
    readMinutes: article.readMinutes,
    symbol: article.symbol || sampleSymbols[article.categoryId],
    featured: article.featured ?? false,
    title: article.title[locale],
    excerpt: article.excerpt[locale],
    sections: article.sections[locale],
    isSample: true,
    sources: [],
    authorName: locale === "id" ? "Redaksi Asakai Media" : "Asakai Media Editorial",
  };
}

export function getSamplePublicArticles(locale: Locale): PublicArticle[] {
  return articles.map((article) => toSamplePublicArticle(article, locale));
}

export function getSamplePublicArticlesByCategory(locale: Locale, categoryId: CategoryId): PublicArticle[] {
  return articles
    .filter((article) => article.categoryId === categoryId)
    .map((article) => toSamplePublicArticle(article, locale));
}

export function getSamplePublicArticle(locale: Locale, slug: string): PublicArticle | null {
  const article = articles.find((item) => item.slug === slug);
  return article ? toSamplePublicArticle(article, locale) : null;
}

export function searchSamplePublicArticles(locale: Locale, query: string): PublicArticle[] {
  return searchArticles(query, locale).map((article) => toSamplePublicArticle(article, locale));
}
