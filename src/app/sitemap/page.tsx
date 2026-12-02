import type { Metadata } from "next";
import Link from "next/link";
import { getBrands } from "@/api/brands";
import { virtualCollections } from "@/config/collectionMetadata";
import { getBlogPosts } from "@/lib/blog";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { translateCategoryName } from "@/lib/i18n/products";
import { getLocale } from "@/lib/i18n/server";
import { generatePageMetadata } from "@/lib/metadata";
import { getSitemapCategories, VIRTUAL_COLLECTION_SLUGS } from "@/lib/sitemap";
import { decodeHtmlEntities } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = getDictionary(await getLocale());
  return generatePageMetadata({ title: t.sitemap.title, description: t.sitemap.intro, slug: "sitemap" });
}

/** Leaves a section out, rather than breaking the page, when WordPress cannot be reached. */
async function orEmpty<T>(items: Promise<T[]>): Promise<T[]> {
  return items.catch((error) => {
    console.error("Sitemap page: could not load a section:", error);
    return [];
  });
}

/** The sitemap for shoppers. Search engines use /sitemap.xml, which also lists every product. */
export default async function SitemapPage() {
  const locale = await getLocale();
  const t = getDictionary(locale);

  const [categories, brands, posts] = await Promise.all([
    orEmpty(getSitemapCategories()),
    orEmpty(getBrands()),
    orEmpty(getBlogPosts(1, 20).then((result) => result.posts)),
  ]);

  // The same translated names as the footer; any other category uses its WooCommerce name.
  const collectionLabels: Record<string, string> = {
    men: t.footer.mens,
    women: t.footer.womens,
    unisex: t.footer.unisex,
    luxury: t.nav.luxury,
    offers: t.nav.offers,
  };

  const sections: { title: string; links: { href: string; label: string }[]; wide?: boolean }[] = [
    {
      title: t.footer.shop,
      links: [
        { href: "/", label: t.nav.home },
        { href: "/collections", label: t.footer.allPerfumes },
        ...categories
          .filter((category) => !VIRTUAL_COLLECTION_SLUGS.includes(category.slug))
          .map((category) => ({
            href: `/collections/${category.slug}`,
            label: collectionLabels[category.slug] || translateCategoryName(decodeHtmlEntities(category.name), locale),
          })),
        ...VIRTUAL_COLLECTION_SLUGS.map((slug) => ({
          href: `/collections/${slug}`,
          label: collectionLabels[slug] || translateCategoryName(virtualCollections[slug].title, locale),
        })),
      ],
    },
    {
      title: t.footer.support,
      links: [
        { href: "/contact", label: t.footer.contactUs },
        { href: "/our-boutique", label: t.nav.boutique },
        { href: "/returns", label: t.policies.requestReturn },
        { href: "/shipping", label: t.policies.shipping },
        { href: "/refund", label: t.policies.refund },
        { href: "/privacy", label: t.policies.privacy },
        { href: "/terms", label: t.policies.terms },
      ],
    },
    {
      title: t.blog.title,
      links: [
        { href: "/blog", label: t.sitemap.allPosts },
        ...posts.map((post) => ({ href: `/blog/${post.slug}`, label: post.title })),
      ],
    },
    {
      title: t.nav.brands,
      wide: true,
      links: [
        { href: "/brands", label: t.sitemap.allBrands },
        ...brands
          .filter((brand) => brand.count > 0)
          .map((brand) => ({ href: `/brands/${brand.slug}`, label: decodeHtmlEntities(brand.name) })),
      ],
    },
  ];

  return (
    <div className="pt-32 pb-24 px-6 lg:px-12 bg-brand-bg min-h-screen">
      <div className="mx-auto max-w-7xl">
        <header className="mb-12 border-b border-brand-border pb-8">
          <h1 className="text-4xl md:text-5xl font-serif text-brand-text mb-4">{t.sitemap.title}</h1>
          <p className="text-brand-text-muted max-w-2xl text-lg">{t.sitemap.intro}</p>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-12">
          {sections.map((section) => (
            <section key={section.title} className={section.wide ? "sm:col-span-2 lg:col-span-3" : undefined}>
              <h2 className="text-sm font-medium uppercase tracking-widest text-brand-text mb-6">{section.title}</h2>
              <ul className={section.wide ? "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-3.5" : "flex flex-col gap-3.5"}>
                {section.links.map((link) => (
                  <li key={link.href}>
                    {/* No prefetch: this page can hold over a hundred links. */}
                    <Link href={link.href} prefetch={false} className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">
                      <bdi>{link.label}</bdi>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
