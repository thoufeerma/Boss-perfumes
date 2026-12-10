import "server-only";

import type { Locale } from "@/lib/i18n/config";

/**
 * About Us page content, edited in WordPress under "About Us" (plugin source:
 * wordpress/boss-about-page). Until the plugin is installed, or if WordPress cannot be
 * reached, the page shows the built-in text below, which matches the plugin's defaults.
 */

type Translated = { en: string; ar: string };

export interface AboutImage {
  url: string;
  width: number;
  height: number;
  alt: string;
}

interface AboutData {
  hero: { eyebrow: Translated; heading: Translated; intro: Translated; image: AboutImage | null };
  story: { heading: Translated; body: Translated; image: AboutImage | null };
  values: { heading: Translated; items: { title: Translated; text: Translated }[] };
  gallery: { heading: Translated; images: AboutImage[] };
  visit: {
    heading: Translated;
    text: Translated;
    address: Translated;
    hours: Translated;
    phone: string;
    email: string;
    mapUrl: string;
  };
  cta: { heading: Translated; text: Translated; button: Translated; link: string };
}

/** The page in one language, ready to render. Empty strings mean "hide". */
export interface AboutContent {
  hero: { eyebrow: string; heading: string; intro: string; image: AboutImage };
  story: { heading: string; paragraphs: string[]; image: AboutImage };
  values: { heading: string; items: { title: string; text: string }[] };
  gallery: { heading: string; images: AboutImage[] };
  visit: {
    heading: string;
    text: string;
    addressLines: string[];
    hoursLines: string[];
    phone: string;
    email: string;
    mapUrl: string;
  };
  cta: { heading: string; text: string; button: string; link: string };
}

const STORE_PHOTOS: AboutImage[] = [8, 1, 2, 3, 4, 5, 6, 7].map((n) => ({
  url: `/shop images/shop image (${n}).webp`,
  width: 1200,
  height: 1500,
  alt: "Inside the Boss Perfumes store in Deira, Dubai",
}));

const DEFAULT_MAP_URL =
  "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3607.9625681677812!2d55.30117320000001!3d25.271844599999998!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3e5f5cbc0000002f%3A0xa5b5c5cb81e6772e!2sBOSS%20GENERAL%20TRADING%20(L.L.C)!5e0!3m2!1sen!2sin!4v1785224476220!5m2!1sen!2sin";

const DEFAULT_ABOUT: AboutData = {
  hero: {
    eyebrow: { en: "About Us", ar: "من نحن" },
    heading: { en: "Fragrance, Thoughtfully Chosen", ar: "عطور مختارة بعناية" },
    intro: {
      en: "Boss Perfumes is a Dubai fragrance house by Boss General Trading L.L.C. From our store in Deira and our online boutique, we bring you authentic perfumes from the world's most loved fragrance houses.",
      ar: "بوس للعطور دار عطور في دبي تابعة لشركة بوس للتجارة العامة ذ.م.م. من متجرنا في ديرة ومتجرنا الإلكتروني، نقدّم لك عطوراً أصلية من أشهر دور العطور في العالم.",
    },
    image: null,
  },
  story: {
    heading: { en: "Our Story", ar: "قصتنا" },
    body: {
      en: "Boss Perfumes began with a simple belief: a fragrance is personal, and choosing one should feel personal too. From our store in the heart of Deira, Dubai, we have built a collection that brings together iconic designer houses, celebrated Arabian perfumers and niche discoveries.\n\nEvery bottle we sell is genuine, sourced from trusted suppliers and stored with care. Whether you visit us in store or shop online, our team is here to help you find a scent that feels like yours.",
      ar: "بدأت بوس للعطور بفكرة بسيطة: العطر شيء شخصي، واختياره يجب أن يكون تجربة شخصية أيضاً. من متجرنا في قلب ديرة بدبي، بنينا مجموعة تجمع بين دور العطور العالمية الشهيرة وصنّاع العطور العربية المميزين واكتشافات العطور النيش.\n\nكل عطر نبيعه أصلي، نحصل عليه من موردين موثوقين ونحفظه بعناية. سواء زرتنا في المتجر أو تسوّقت عبر الإنترنت، فريقنا هنا ليساعدك في العثور على العطر الذي يشبهك.",
    },
    image: null,
  },
  values: {
    heading: { en: "Why Shop With Us", ar: "لماذا تتسوّق معنا" },
    items: [
      {
        title: { en: "Authentic Fragrances", ar: "عطور أصلية" },
        text: { en: "Every perfume is genuine and comes from trusted suppliers.", ar: "كل عطر أصلي ويأتي من موردين موثوقين." },
      },
      {
        title: { en: "A Curated Collection", ar: "مجموعة مختارة" },
        text: {
          en: "Designer, Arabian and niche houses, chosen for their quality and character.",
          ar: "دور عطور عالمية وعربية ونيش، مختارة لجودتها وطابعها المميز.",
        },
      },
      {
        title: { en: "Expert Guidance", ar: "استشارة متخصصة" },
        text: {
          en: "Our fragrance team helps you discover scents by notes, mood and occasion.",
          ar: "يساعدك فريقنا في اكتشاف العطور حسب المكونات والمزاج والمناسبة.",
        },
      },
      {
        title: { en: "Delivery Across the UAE", ar: "توصيل في جميع أنحاء الإمارات" },
        text: {
          en: "Order online and receive your fragrance at your door, anywhere in the UAE.",
          ar: "اطلب عبر الإنترنت واستلم عطرك عند باب منزلك في أي مكان في الإمارات.",
        },
      },
    ],
  },
  gallery: { heading: { en: "Inside Our Store", ar: "داخل متجرنا" }, images: [] },
  visit: {
    heading: { en: "Visit Us Today", ar: "زورونا اليوم" },
    text: {
      en: "Discover your signature scent in person. Our fragrance experts are ready to guide you through our exclusive collections.",
      ar: "اكتشف عطرك المميز شخصياً. خبراء العطور لدينا مستعدون لإرشادك عبر مجموعاتنا الحصرية.",
    },
    address: {
      en: "Shop No: 11 & 12, Al Zarouni Building\nNear Kuwait Mosque, Al Dhagaya Street\nDeira, Dubai, United Arab Emirates\nP.O. Box: 81130",
      ar: "محل رقم 11 و12، بناية الزروني\nبالقرب من مسجد الكويت، شارع الضغاية\nديرة، دبي، الإمارات العربية المتحدة\nص.ب: 81130",
    },
    hours: { en: "", ar: "" },
    phone: "+971 54 555 9023",
    email: "Bossgen@emirates.net.ae",
    mapUrl: DEFAULT_MAP_URL,
  },
  cta: {
    heading: { en: "Find Your Signature Scent", ar: "اكتشف عطرك المميز" },
    text: {
      en: "Explore our collections of designer, Arabian and niche fragrances.",
      ar: "استكشف مجموعاتنا من العطور العالمية والعربية والنيش.",
    },
    button: { en: "Shop the Collection", ar: "تسوّق المجموعة" },
    link: "/collections",
  },
};

/* ------------------------------ Parsing ------------------------------ */

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function translated(value: unknown): Translated {
  const v = (value ?? {}) as Record<string, unknown>;
  return { en: str(v.en), ar: str(v.ar) };
}

function image(value: unknown): AboutImage | null {
  const v = (value ?? {}) as Record<string, unknown>;
  const url = str(v.url);
  if (!/^https?:\/\//i.test(url)) return null;
  return { url, width: Number(v.width) || 1600, height: Number(v.height) || 1000, alt: str(v.alt) };
}

/** Site paths or http(s) addresses only, so nothing unsafe ends up in an href. */
function safeLink(value: unknown): string {
  const link = str(value);
  if (/^https?:\/\//i.test(link)) return link;
  return link.startsWith("/") && !link.startsWith("//") ? link : "";
}

/** Only Google Maps embeds may be framed. */
function safeMapUrl(value: unknown): string {
  const url = str(value);
  return /^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed\?/i.test(url) ? url : "";
}

function parse(raw: Record<string, any>): AboutData {
  return {
    hero: {
      eyebrow: translated(raw.hero?.eyebrow),
      heading: translated(raw.hero?.heading),
      intro: translated(raw.hero?.intro),
      image: image(raw.hero?.image),
    },
    story: { heading: translated(raw.story?.heading), body: translated(raw.story?.body), image: image(raw.story?.image) },
    values: {
      heading: translated(raw.values?.heading),
      items: (Array.isArray(raw.values?.items) ? raw.values.items : []).map((item: Record<string, unknown>) => ({
        title: translated(item?.title),
        text: translated(item?.text),
      })),
    },
    gallery: {
      heading: translated(raw.gallery?.heading),
      images: (Array.isArray(raw.gallery?.images) ? raw.gallery.images : []).map(image).filter(Boolean) as AboutImage[],
    },
    visit: {
      heading: translated(raw.visit?.heading),
      text: translated(raw.visit?.text),
      address: translated(raw.visit?.address),
      hours: translated(raw.visit?.hours),
      phone: str(raw.visit?.phone),
      email: str(raw.visit?.email),
      mapUrl: safeMapUrl(raw.visit?.map_url),
    },
    cta: {
      heading: translated(raw.cta?.heading),
      text: translated(raw.cta?.text),
      button: translated(raw.cta?.button),
      link: safeLink(raw.cta?.link),
    },
  };
}

async function fetchAbout(): Promise<AboutData> {
  const apiUrl = process.env.WORDPRESS_API_URL;
  if (!apiUrl) return DEFAULT_ABOUT;

  try {
    const res = await fetch(`${apiUrl}/boss/v1/about`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return DEFAULT_ABOUT; // 404 until the plugin is installed and activated
    return parse(await res.json());
  } catch (error) {
    console.error("Failed to fetch About Us content:", error);
    return DEFAULT_ABOUT;
  }
}

/* ---------------------------- Localizing ---------------------------- */

function lines(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export async function getAboutContent(locale: Locale): Promise<AboutContent> {
  const data = await fetchAbout();
  // An empty Arabic text falls back to the English one.
  const t = (value: Translated) => (locale === "ar" && value.ar ? value.ar : value.en);

  return {
    hero: {
      eyebrow: t(data.hero.eyebrow),
      heading: t(data.hero.heading),
      intro: t(data.hero.intro),
      image: data.hero.image ?? STORE_PHOTOS[0],
    },
    story: {
      heading: t(data.story.heading),
      paragraphs: t(data.story.body).split(/\r?\n\s*\r?\n/).map((p) => p.trim()).filter(Boolean),
      image: data.story.image ?? STORE_PHOTOS[3],
    },
    values: {
      heading: t(data.values.heading),
      items: data.values.items.map((item) => ({ title: t(item.title), text: t(item.text) })).filter((item) => item.title),
    },
    gallery: {
      heading: t(data.gallery.heading),
      images: data.gallery.images.length > 0 ? data.gallery.images : STORE_PHOTOS,
    },
    visit: {
      heading: t(data.visit.heading),
      text: t(data.visit.text),
      addressLines: lines(t(data.visit.address)),
      hoursLines: lines(t(data.visit.hours)),
      phone: data.visit.phone,
      email: data.visit.email,
      mapUrl: data.visit.mapUrl,
    },
    cta: {
      heading: t(data.cta.heading),
      text: t(data.cta.text),
      button: t(data.cta.button),
      link: data.cta.link,
    },
  };
}
