export interface ACFHomepageData {
  hero_heading?: string;
  hero_description?: string;
  hero_primary_button_text?: string;
  hero_primary_button_link?: string;
  hero_secondary_button_text?: string;
  hero_secondary_button_link?: string;
  hero_image?: {
    url: string;
    alt?: string;
  };
  combo_heading?: string;
  combo_description?: string;
  combo_button_text?: string;
  combo_button_link?: string;
  combo_background_image?: {
    url: string;
    alt?: string;
  };
  combo_left_label?: string;
  combo_left_heading?: string;
  combo_left_description?: string;
  combo_left_button_text?: string;
  combo_left_button_link?: string;
  combo_left_background_image?: {
    url: string;
    alt?: string;
  };
}

export interface WPPage {
  id: number;
  slug: string;
  acf: ACFHomepageData;
}

export async function getHomepageACF(): Promise<ACFHomepageData | null> {
  const wpApiUrl = process.env.WORDPRESS_API_URL;
  
  if (!wpApiUrl) {
    console.error("Missing WORDPRESS_API_URL in environment variables.");
    return null;
  }

  try {
    const res = await fetch(`${wpApiUrl}/wp/v2/pages?slug=homepage&acf_format=standard`, {
      next: { revalidate: 60 },
    });

    if (!res.ok) {
      console.error(`WordPress API Error: ${res.status}`);
      return null;
    }

    const data: WPPage[] = await res.json();
    const page = data[0];

    return page?.acf ?? null;
  } catch (error) {
    console.error("Failed to fetch homepage ACF data:", error);
    return null;
  }
}

/* ---------------------------------------------------------------------------
 * Homepage hero mode and banner slides, managed in WordPress under "Hero Banner"
 * (plugin source: wordpress/boss-hero-banner). Until that plugin is installed the
 * endpoint 404s and the homepage keeps the split hero.
 * ------------------------------------------------------------------------- */

export type HeroMode = "split" | "banner" | "hidden";

export interface HeroBannerImage {
  url: string;
  width: number;
  height: number;
}

export interface HeroBannerSlide {
  id: number;
  alt: string;
  /** "/path" on this store, an absolute http(s) URL, or "" for no link. */
  link: string;
  newTab: boolean;
  desktop: HeroBannerImage;
  mobile: HeroBannerImage | null;
}

export interface HeroSettings {
  mode: HeroMode;
  intervalSeconds: number;
  slides: HeroBannerSlide[];
}

const DEFAULT_HERO_SETTINGS: HeroSettings = { mode: "split", intervalSeconds: 6, slides: [] };

type RawImage = { url?: unknown; width?: unknown; height?: unknown } | null | undefined;

function toImage(value: RawImage): HeroBannerImage | null {
  if (!value || typeof value.url !== "string" || !/^https?:\/\//i.test(value.url)) return null;
  return { url: value.url, width: Number(value.width) || 0, height: Number(value.height) || 0 };
}

/** Accepts only links that are safe to put in an href: site paths or http(s) URLs. */
function toSafeLink(value: unknown): string {
  const link = typeof value === "string" ? value.trim() : "";
  if (/^https?:\/\//i.test(link)) return link;
  if (link.startsWith("/") && !link.startsWith("//")) return link;
  return "";
}

export async function getHeroSettings(): Promise<HeroSettings> {
  const wpApiUrl = process.env.WORDPRESS_API_URL;
  if (!wpApiUrl) return DEFAULT_HERO_SETTINGS;

  try {
    const res = await fetch(`${wpApiUrl}/boss/v1/hero`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return DEFAULT_HERO_SETTINGS; // 404 until the plugin is installed

    const data = await res.json();
    const mode: HeroMode = ["split", "banner", "hidden"].includes(data?.mode) ? data.mode : "split";
    const slides: HeroBannerSlide[] = (Array.isArray(data?.slides) ? data.slides : [])
      .map((s: { id?: unknown; alt?: unknown; link?: unknown; new_tab?: unknown; desktop?: RawImage; mobile?: RawImage }): HeroBannerSlide | null => {
        const desktop = toImage(s?.desktop);
        if (!desktop) return null;
        return {
          id: Number(s.id) || 0,
          alt: typeof s.alt === "string" ? s.alt : "",
          link: toSafeLink(s.link),
          newTab: Boolean(s.new_tab),
          desktop,
          mobile: toImage(s.mobile),
        };
      })
      .filter(Boolean) as HeroBannerSlide[];

    const interval = Number(data?.interval_seconds);
    return {
      mode,
      intervalSeconds: Number.isFinite(interval) ? Math.min(30, Math.max(2, interval)) : 6,
      slides,
    };
  } catch (error) {
    console.error("Failed to fetch hero settings:", error);
    return DEFAULT_HERO_SETTINGS;
  }
}
