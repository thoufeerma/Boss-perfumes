import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBlogPost } from "@/lib/blog";
import { formatDate } from "@/lib/i18n/format";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getLocale } from "@/lib/i18n/server";
import { generatePageMetadata, SITE_URL } from "@/lib/metadata";

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const post = await getBlogPost((await params).slug);
  if (!post) notFound();

  return generatePageMetadata({
    title: post.title,
    description: post.excerpt,
    slug: `blog/${post.slug}`,
    type: "article",
    image: post.heroImage?.url,
  });
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const post = await getBlogPost((await params).slug);
  if (!post) notFound();

  const locale = await getLocale();
  const t = getDictionary(locale);

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    datePublished: post.publishedAt,
    dateModified: post.modifiedAt,
    mainEntityOfPage: `${SITE_URL}/blog/${post.slug}`,
    ...(post.heroImage ? { image: [post.heroImage.url] } : {}),
    author: { "@type": "Organization", name: "Boss Perfumes", url: SITE_URL },
    publisher: { "@type": "Organization", name: "Boss Perfumes", url: SITE_URL },
  };

  return (
    <div className="pt-32 pb-24 px-6 lg:px-12 bg-brand-bg min-h-screen">
      <script
        type="application/ld+json"
        // "<" is escaped so a title can never close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }}
      />
      <article className="mx-auto max-w-3xl">
        <Link href="/blog" className="text-xs uppercase tracking-widest text-brand-text-muted hover:text-brand-text transition-colors">
          {t.blog.back}
        </Link>
        <header className="mt-8 mb-10">
          <time dateTime={post.publishedAt} className="text-xs uppercase tracking-widest text-brand-text-muted">
            {formatDate(post.publishedAt, locale)}
          </time>
          <h1 dir="auto" className="mt-3 text-4xl md:text-5xl leading-tight font-serif text-brand-text">{post.title}</h1>
        </header>

        {post.heroImage && (
          <Image
            src={post.heroImage.url}
            alt={post.heroImage.alt}
            width={post.heroImage.width}
            height={post.heroImage.height}
            priority
            sizes="(max-width: 768px) 100vw, 768px"
            className="mb-10 h-auto w-full"
          />
        )}

        {/* Sanitized in lib/blog. dir="auto" lets an Arabic post read right to left. */}
        <div dir="auto" className="blog-content" dangerouslySetInnerHTML={{ __html: post.html }} />
      </article>
    </div>
  );
}
