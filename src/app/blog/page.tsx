import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBlogPosts } from "@/lib/blog";
import { formatDate } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getLocale } from "@/lib/i18n/server";
import { generatePageMetadata } from "@/lib/metadata";

interface BlogPageProps {
  searchParams: Promise<{ page?: string | string[] }>;
}

/** The page number from the URL, or null when it is not a positive whole number. */
function parsePage(value: string | string[] | undefined): number | null {
  if (value === undefined) return 1;
  return typeof value === "string" && /^[1-9]\d{0,4}$/.test(value) ? Number(value) : null;
}

function pageHref(page: number): string {
  return page > 1 ? `/blog?page=${page}` : "/blog";
}

export async function generateMetadata({ searchParams }: BlogPageProps): Promise<Metadata> {
  const t = getDictionary(await getLocale());
  const page = parsePage((await searchParams).page) ?? 1;
  return generatePageMetadata({
    title: t.blog.title,
    description: t.blog.intro,
    slug: pageHref(page).slice(1),
  });
}

export default async function BlogPage({ searchParams }: BlogPageProps) {
  const locale = await getLocale();
  const t = getDictionary(locale);
  const page = parsePage((await searchParams).page);
  if (page === null) notFound();

  const result = await getBlogPosts(page).catch((error) => {
    console.error("Failed to load blog posts:", error);
    return null;
  });
  if (result && page > 1 && result.posts.length === 0) notFound();

  return (
    <div className="pt-32 pb-24 px-6 lg:px-12 bg-brand-bg min-h-screen">
      <div className="mx-auto max-w-7xl">
        <header className="mb-12 border-b border-brand-border pb-8">
          <h1 className="text-4xl md:text-5xl font-serif text-brand-text mb-4">{t.blog.title}</h1>
          <p className="text-brand-text-muted max-w-2xl text-lg">{t.blog.intro}</p>
        </header>

        {!result || result.posts.length === 0 ? (
          <p className="py-16 text-center text-brand-text-muted">{result ? t.blog.empty : t.blog.error}</p>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-14">
            {result.posts.map((post) => (
              <li key={post.id}>
                <Link href={`/blog/${post.slug}`} className="group block">
                  <div className="relative aspect-[4/3] mb-5 overflow-hidden bg-brand-bg-secondary flex items-center justify-center">
                    {post.image ? (
                      <Image
                        src={post.image.url}
                        alt=""
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <span className="font-serif text-2xl text-brand-text-muted" aria-hidden="true">Boss Perfumes</span>
                    )}
                  </div>
                  <time dateTime={post.publishedAt} className="text-xs uppercase tracking-widest text-brand-text-muted">
                    {formatDate(post.publishedAt, locale)}
                  </time>
                  <h2 dir="auto" className="mt-2 mb-3 text-2xl font-serif text-brand-text group-hover:text-brand-accent transition-colors">
                    {post.title}
                  </h2>
                  <p dir="auto" className="text-sm leading-relaxed text-brand-text-muted line-clamp-3">{post.excerpt}</p>
                  <span className="mt-4 inline-block text-xs font-medium uppercase tracking-widest text-brand-text border-b border-brand-text pb-1">
                    {t.blog.readMore}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {result && result.totalPages > 1 && (
          <nav aria-label={t.blog.title} className="mt-16 flex items-center justify-center gap-8 text-sm text-brand-text">
            {page > 1 && (
              <Link href={pageHref(page - 1)} rel="prev" className="hover:text-brand-accent transition-colors">{t.blog.newer}</Link>
            )}
            <span className="text-brand-text-muted" dir="ltr">{page} / {result.totalPages}</span>
            {page < result.totalPages && (
              <Link href={pageHref(page + 1)} rel="next" className="hover:text-brand-accent transition-colors">{t.blog.older}</Link>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}
