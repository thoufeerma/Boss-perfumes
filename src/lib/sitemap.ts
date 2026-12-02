import "server-only";

import { getCategories, type WCCategory } from "@/api/categories";
import { virtualCollections } from "@/config/collectionMetadata";

/** Public pages that always exist. Account, cart and checkout pages are left out. */
export const STATIC_PATHS = [
  "", "/collections", "/brands", "/blog", "/our-boutique", "/contact",
  "/returns", "/shipping", "/refund", "/privacy", "/terms", "/sitemap",
];

export const VIRTUAL_COLLECTION_SLUGS = Object.keys(virtualCollections);

// Catch-all WooCommerce categories that mean nothing to shoppers.
const HIDDEN_CATEGORIES = ["uncategorized", "other"];

/** Product categories that have products in them. */
export async function getSitemapCategories(): Promise<WCCategory[]> {
  const categories = await getCategories({ hide_empty: "true", per_page: "100" });
  return categories.filter((category) => !HIDDEN_CATEGORIES.includes(category.slug));
}

/** Every published product. Throws if any page of results fails, so none go missing. */
export async function getAllProductUrls(): Promise<{ slug: string; modifiedAt: string }[]> {
  const apiUrl = process.env.WORDPRESS_API_URL;
  if (!apiUrl) throw new Error("WORDPRESS_API_URL is not set.");

  const fetchPage = async (page: number) => {
    const params = new URLSearchParams({
      page: String(page), per_page: "100", orderby: "id", order: "asc", _fields: "slug,modified_gmt",
    });
    const res = await fetch(`${apiUrl}/wp/v2/product?${params}`, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`WordPress products error: ${res.status}`);
    return {
      products: (await res.json()) as { slug: string; modified_gmt: string }[],
      totalPages: Number(res.headers.get("x-wp-totalpages")) || 1,
    };
  };

  const first = await fetchPage(1);
  const rest = await Promise.all(
    Array.from({ length: first.totalPages - 1 }, (_, i) => fetchPage(i + 2))
  );
  return [first, ...rest]
    .flatMap((result) => result.products)
    .map((product) => ({ slug: product.slug, modifiedAt: `${product.modified_gmt}Z` }));
}
