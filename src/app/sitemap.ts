import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getBrands } from "@/api/brands";
import { getAllBlogPosts } from "@/lib/blog";
import { SITE_URL } from "@/lib/metadata";
import { getAllProductUrls, getSitemapCategories, STATIC_PATHS, VIRTUAL_COLLECTION_SLUGS } from "@/lib/sitemap";

/**
 * /sitemap.xml for search engines. Built on request from cached WordPress data, so new
 * products (within about an hour) and posts appear without a deploy. If WordPress is down
 * this fails rather than publishing a partial list; search engines simply retry.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Not at build time: a WordPress outage must not block a deploy.
  await connection();

  const [categories, brands, products, posts] = await Promise.all([
    getSitemapCategories(),
    getBrands(),
    getAllProductUrls(),
    getAllBlogPosts(),
  ]);
  if (categories.length === 0) throw new Error("Sitemap: no product categories returned.");

  const collections = new Set([...VIRTUAL_COLLECTION_SLUGS, ...categories.map((category) => category.slug)]);

  return [
    ...STATIC_PATHS.map((path) => ({ url: `${SITE_URL}${path}` })),
    ...[...collections].map((slug) => ({ url: `${SITE_URL}/collections/${slug}` })),
    ...brands.filter((brand) => brand.count > 0).map((brand) => ({ url: `${SITE_URL}/brands/${brand.slug}` })),
    ...products.map(({ slug, modifiedAt }) => ({ url: `${SITE_URL}/product/${slug}`, lastModified: modifiedAt })),
    ...posts.map((post) => ({ url: `${SITE_URL}/blog/${post.slug}`, lastModified: post.modifiedAt })),
  ];
}
