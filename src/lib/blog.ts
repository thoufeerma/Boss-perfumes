import "server-only";

import { cache } from "react";
import sanitizeHtml from "sanitize-html";
import { decodeHtmlEntities } from "@/lib/utils";
import { SITE_URL } from "@/lib/metadata";

/**
 * Blog posts, written by staff in WordPress under Posts. Published posts appear here
 * within about a minute; drafts, scheduled and password-protected posts do not.
 *
 * Functions throw when WordPress cannot be reached, so an outage is never mistaken for
 * "no posts" or "post deleted" (which search engines would act on).
 */

export const POSTS_PER_PAGE = 9;

export interface BlogImage {
  url: string;
  alt: string;
  width: number;
  height: number;
}

export interface BlogPostSummary {
  id: number;
  /** Already percent-encoded by WordPress (for example for Arabic titles). */
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  modifiedAt: string;
  image: BlogImage | null;
}

export interface BlogPost extends BlogPostSummary {
  /** Sanitized HTML, safe to render. */
  html: string;
  /** Full-size image for the article page. */
  heroImage: BlogImage | null;
}

interface RawSize { source_url?: string; width?: number; height?: number }
interface RawPost {
  id: number;
  slug: string;
  title: { rendered: string };
  excerpt: { rendered: string; protected?: boolean };
  content?: { rendered: string; protected?: boolean };
  date_gmt: string;
  modified_gmt: string;
  _embedded?: {
    "wp:featuredmedia"?: {
      source_url?: string;
      alt_text?: string;
      media_details?: { width?: number; height?: number; sizes?: Record<string, RawSize> };
    }[];
  };
}

const SUMMARY_FIELDS = "id,slug,title,excerpt,date_gmt,modified_gmt,_links,_embedded";

async function fetchPosts(params: Record<string, string>): Promise<Response> {
  const apiUrl = process.env.WORDPRESS_API_URL;
  if (!apiUrl) throw new Error("WORDPRESS_API_URL is not set.");

  return fetch(`${apiUrl}/wp/v2/posts?${new URLSearchParams(params)}`, {
    next: { revalidate: 60 },
    signal: AbortSignal.timeout(10000),
  });
}

function toText(html: string): string {
  return decodeHtmlEntities(sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }))
    .replace(/\s+/g, " ")
    .replace(/\s*\[(…|\.{3}|&hellip;)\]\s*$/, "…")
    .trim();
}

function toImage(post: RawPost, preferredSizes: string[]): BlogImage | null {
  const media = post._embedded?.["wp:featuredmedia"]?.[0];
  if (!media?.source_url) return null;

  const sizes = media.media_details?.sizes;
  const size = preferredSizes.map((name) => sizes?.[name]).find((s) => s?.source_url);
  return {
    url: size?.source_url || media.source_url,
    alt: media.alt_text || "",
    width: size?.width || media.media_details?.width || 1200,
    height: size?.height || media.media_details?.height || 800,
  };
}

function toSummary(post: RawPost): BlogPostSummary {
  return {
    id: post.id,
    slug: post.slug,
    title: toText(post.title.rendered),
    excerpt: toText(post.excerpt.rendered),
    publishedAt: `${post.date_gmt}Z`,
    modifiedAt: `${post.modified_gmt}Z`,
    image: toImage(post, ["medium_large", "large"]),
  };
}

/** The sample post WordPress creates on installation. */
function isSamplePost(post: Pick<RawPost, "slug" | "title">): boolean {
  return post.slug === "hello-world" && post.title.rendered === "Hello world!";
}

const getSamplePostIds = cache(async (): Promise<number[]> => {
  const res = await fetchPosts({ slug: "hello-world", _fields: "id,slug,title" });
  if (!res.ok) throw new Error(`WordPress posts error: ${res.status}`);
  return ((await res.json()) as RawPost[]).filter(isSamplePost).map((post) => post.id);
});

export async function getBlogPosts(
  page = 1,
  perPage = POSTS_PER_PAGE
): Promise<{ posts: BlogPostSummary[]; totalPages: number }> {
  const hidden = await getSamplePostIds();
  const res = await fetchPosts({
    page: String(page),
    per_page: String(perPage),
    _embed: "wp:featuredmedia",
    _fields: SUMMARY_FIELDS,
    ...(hidden.length > 0 ? { exclude: hidden.join(",") } : {}),
  });

  // WordPress answers 400 for a page past the last one.
  if (res.status === 400 && page > 1) return { posts: [], totalPages: 0 };
  if (!res.ok) throw new Error(`WordPress posts error: ${res.status}`);

  const posts = (await res.json()) as RawPost[];
  return {
    posts: posts.filter((post) => !post.excerpt.protected).map(toSummary),
    totalPages: Number(res.headers.get("x-wp-totalpages")) || 0,
  };
}

/** Every published post, for the sitemaps. */
export async function getAllBlogPosts(): Promise<BlogPostSummary[]> {
  const first = await getBlogPosts(1, 100);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => getBlogPosts(i + 2, 100))
  );
  return [first, ...rest].flatMap((result) => result.posts);
}

/** A published post by its URL slug, or null when there is none. */
export const getBlogPost = cache(async (slug: string): Promise<BlogPost | null> => {
  let decodedSlug: string;
  try {
    decodedSlug = decodeURIComponent(slug);
  } catch {
    return null; // malformed URL
  }

  const res = await fetchPosts({
    slug: decodedSlug,
    _embed: "wp:featuredmedia",
    _fields: `${SUMMARY_FIELDS},content`,
  });
  if (!res.ok) throw new Error(`WordPress posts error: ${res.status}`);

  const post = ((await res.json()) as RawPost[])[0];
  if (!post?.content || post.content.protected || isSamplePost(post)) return null;

  return {
    ...toSummary(post),
    heroImage: toImage(post, ["1536x1536", "large"]),
    html: cleanPostHtml(post.content.rendered),
  };
});

/**
 * Points links made with WordPress's link picker (which use the CMS address) at the
 * matching storefront page. WordPress posts live at /<slug>/.
 */
export function toStorefrontLink(href: string): string {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href; // already relative, for example /collections/men
  }

  const siteHost = new URL(SITE_URL).hostname;
  if (url.hostname === siteHost || `www.${url.hostname}` === siteHost) {
    return url.pathname + url.search + url.hash;
  }

  const cmsUrl = process.env.NEXT_PUBLIC_WC_STORE_URL;
  if (!cmsUrl || url.hostname !== new URL(cmsUrl).hostname) return href;

  const parts = url.pathname.split("/").filter(Boolean);
  const last = parts[parts.length - 1];
  if (parts.length === 0) return "/";
  if (parts[0] === "product" && parts.length === 2) return `/product/${last}`;
  if (parts[0] === "product-category" && parts.length > 1) return `/collections/${last}`;
  if (parts.length === 1 && last === "shop") return "/collections";
  if (parts.length === 1 && !last.includes(".")) return `/blog/${last}${url.hash}`;
  return href; // uploaded files and anything else
}

/** Keeps ordinary article formatting and drops scripts, styles, forms and event handlers. */
export function cleanPostHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "h2", "h3", "h4", "h5", "h6", "p", "br", "hr", "blockquote", "cite", "pre", "code",
      "strong", "b", "em", "i", "u", "s", "del", "mark", "small", "sub", "sup", "a",
      "ul", "ol", "li", "figure", "figcaption", "img", "iframe",
      "table", "caption", "thead", "tbody", "tfoot", "tr", "th", "td",
    ],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "srcset", "sizes", "alt", "width", "height", "loading"],
      iframe: ["src", "title", "allow", "allowfullscreen", "loading"],
      ol: ["start", "reversed"],
      th: ["colspan", "rowspan", "scope"],
      td: ["colspan", "rowspan"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["http", "https"], iframe: ["https"] },
    allowProtocolRelative: false,
    allowedIframeHostnames: ["www.youtube.com", "www.youtube-nocookie.com", "player.vimeo.com"],
    transformTags: {
      h1: "h2", // the page title is the only h1
      a: (tagName, { href = "" }) => {
        const link = toStorefrontLink(href);
        const attribs: Record<string, string> = { href: link };
        if (/^https?:/i.test(link)) {
          attribs.target = "_blank";
          attribs.rel = "noopener noreferrer";
        }
        return { tagName, attribs };
      },
      iframe: (tagName, attribs) => ({
        tagName,
        attribs: {
          src: attribs.src || "",
          title: attribs.title || "Video",
          allow: "encrypted-media; picture-in-picture; fullscreen",
          allowfullscreen: "",
          loading: "lazy",
        },
      }),
    },
    // Videos from any other site lose their src above; remove the empty frame too.
    exclusiveFilter: (frame) => frame.tag === "iframe" && !frame.attribs.src,
  });
}
