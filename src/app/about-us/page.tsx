import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getAboutContent } from "@/lib/about";
import { getLocale } from "@/lib/i18n/server";

const LABELS = {
  en: { phone: "Phone", email: "Email", hours: "Opening hours", directions: "Get directions", map: "Map of the Boss Perfumes store" },
  ar: { phone: "الهاتف", email: "البريد الإلكتروني", hours: "ساعات العمل", directions: "احصل على الاتجاهات", map: "خريطة متجر بوس للعطور" },
};

const DIRECTIONS_URL = "https://www.google.com/maps/search/?api=1&query=BOSS+GENERAL+TRADING+(L.L.C)+Deira+Dubai";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const about = await getAboutContent(locale);
  const title = locale === "ar" ? "من نحن | Boss Perfumes" : "About Us | Boss Perfumes";
  const description = about.hero.intro.length > 160 ? `${about.hero.intro.slice(0, 157).trimEnd()}…` : about.hero.intro;
  return { title, description, alternates: { canonical: "/about-us" } };
}

export default async function AboutUsPage() {
  const locale = await getLocale();
  const about = await getAboutContent(locale);
  const labels = LABELS[locale];
  const { hero, story, values, gallery, visit, cta } = about;

  return (
    <div className="bg-brand-surface">
      {/* 1. Top of the page. Starts below the header, which is see-through with dark text at the top. */}
      <section className="pt-24 md:pt-28 px-4 md:px-6 lg:px-8">
        <div className="relative min-h-[70vh] md:min-h-[78vh] flex items-end overflow-hidden rounded-[24px] bg-brand-text">
        <Image
          src={hero.image.url}
          alt={hero.image.alt || hero.heading}
          fill
          priority
          className="object-cover object-center"
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/20" aria-hidden="true" />
        <div className="relative w-full max-w-[1600px] mx-auto px-6 lg:px-12 pt-32 pb-14 md:pb-20 text-start">
          {hero.eyebrow && (
            <span className="block text-xs md:text-sm font-medium tracking-[0.3em] uppercase text-white/75 mb-6">
              {hero.eyebrow}
            </span>
          )}
          {hero.heading && (
            <h1 className="text-4xl md:text-6xl lg:text-7xl font-serif text-white leading-tight max-w-4xl mb-6">
              {hero.heading}
            </h1>
          )}
          {hero.intro && (
            <p className="text-base md:text-lg text-white/85 font-light leading-relaxed max-w-2xl">{hero.intro}</p>
          )}
        </div>
        </div>
      </section>

      {/* 2. Our story */}
      {(story.heading || story.paragraphs.length > 0) && (
        <section className="py-20 md:py-28 px-6 lg:px-12">
          <div className="mx-auto max-w-[1600px] flex flex-col lg:flex-row items-center gap-12 lg:gap-20">
            <div className="w-full lg:w-1/2 relative aspect-[4/5] lg:aspect-square overflow-hidden rounded-[20px] bg-brand-bg-secondary">
              <Image
                src={story.image.url}
                alt={story.image.alt || story.heading}
                fill
                className="object-cover object-center"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
            </div>
            <div className="w-full lg:w-1/2 text-start">
              {story.heading && (
                <h2 className="text-3xl md:text-5xl font-serif text-brand-text mb-8 leading-tight">{story.heading}</h2>
              )}
              <div className="space-y-6 text-base md:text-lg text-brand-text-muted font-light leading-relaxed max-w-xl">
                {story.paragraphs.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. Reasons to shop with us */}
      {values.items.length > 0 && (
        <section className="py-20 md:py-28 px-6 lg:px-12 bg-brand-bg">
          <div className="mx-auto max-w-[1600px]">
            {values.heading && (
              <h2 className="text-3xl md:text-5xl font-serif text-brand-text text-center mb-14 md:mb-20">{values.heading}</h2>
            )}
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              {values.items.map((item, i) => (
                <li key={i} className="bg-brand-surface border border-brand-border p-8 lg:p-10 text-start">
                  <span className="block font-serif text-4xl text-brand-accent mb-6" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="text-xl font-serif text-brand-text mb-3">{item.title}</h3>
                  {item.text && <p className="text-sm md:text-base text-brand-text-muted font-light leading-relaxed">{item.text}</p>}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* 4. Store photos */}
      {gallery.images.length > 0 && (
        <section className="py-20 md:py-28">
          {gallery.heading && (
            <h2 className="text-3xl md:text-5xl font-serif text-brand-text mb-10 md:mb-14 px-6 lg:px-12 max-w-[1600px] mx-auto text-start">
              {gallery.heading}
            </h2>
          )}
          <div className="flex gap-4 md:gap-6 overflow-x-auto snap-x snap-mandatory px-6 lg:px-12 pb-4 [scrollbar-width:thin]">
            {gallery.images.map((photo, i) => (
              <div
                key={`${photo.url}-${i}`}
                className="relative shrink-0 snap-start w-[78vw] sm:w-[48vw] lg:w-[32vw] aspect-[4/5] overflow-hidden rounded-[20px] bg-brand-bg-secondary"
              >
                <Image
                  src={photo.url}
                  alt={photo.alt || `${gallery.heading} ${i + 1}`}
                  fill
                  className="object-cover object-center"
                  sizes="(max-width: 640px) 78vw, (max-width: 1024px) 48vw, 32vw"
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. Visit us */}
      <section id="visit" className="py-20 md:py-28 px-6 lg:px-12 bg-brand-bg scroll-mt-24">
        <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row items-stretch gap-12 lg:gap-24">
          <div className="w-full md:w-1/2 flex flex-col text-start">
            {visit.heading && (
              <h2 className="text-3xl md:text-5xl lg:text-6xl font-serif text-brand-text mb-6">{visit.heading}</h2>
            )}
            {visit.text && (
              <p className="text-base md:text-lg text-brand-text-muted mb-10 font-light leading-relaxed max-w-md">{visit.text}</p>
            )}
            {visit.addressLines.length > 0 && (
              <address className="not-italic space-y-2 text-sm md:text-base text-brand-text font-light tracking-wide mb-8">
                {visit.addressLines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </address>
            )}
            <dl className="space-y-5 text-sm md:text-base">
              {visit.hoursLines.length > 0 && (
                <div>
                  <dt className="text-xs tracking-widest uppercase text-brand-text-muted mb-1">{labels.hours}</dt>
                  {visit.hoursLines.map((line, i) => (
                    <dd key={i} className="text-brand-text font-light">{line}</dd>
                  ))}
                </div>
              )}
              {visit.phone && (
                <div>
                  <dt className="text-xs tracking-widest uppercase text-brand-text-muted mb-1">{labels.phone}</dt>
                  <dd>
                    <a href={`tel:${visit.phone.replace(/[^\d+]/g, "")}`} dir="ltr" className="text-brand-text font-light hover:text-brand-accent transition-colors">
                      {visit.phone}
                    </a>
                  </dd>
                </div>
              )}
              {visit.email && (
                <div>
                  <dt className="text-xs tracking-widest uppercase text-brand-text-muted mb-1">{labels.email}</dt>
                  <dd>
                    <a href={`mailto:${visit.email}`} className="text-brand-text font-light hover:text-brand-accent transition-colors">
                      {visit.email}
                    </a>
                  </dd>
                </div>
              )}
            </dl>
            <a
              href={DIRECTIONS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-10 self-start inline-flex items-center text-sm font-medium tracking-widest uppercase text-brand-text hover:text-brand-accent transition-colors border-b border-current pb-1"
            >
              {labels.directions}
            </a>
          </div>

          {visit.mapUrl && (
            <div className="w-full md:w-1/2 rounded-[24px] overflow-hidden shadow-2xl bg-gray-100/50 min-h-[400px] md:min-h-[500px] flex">
              <iframe
                src={visit.mapUrl}
                title={labels.map}
                width="100%"
                height="100%"
                style={{ border: 0, minHeight: "400px", flexGrow: 1 }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="w-full h-full"
              />
            </div>
          )}
        </div>
      </section>

      {/* 6. Closing call to action */}
      {cta.heading && (
        <section className="py-20 md:py-28 px-6 lg:px-12 bg-brand-text text-center">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-3xl md:text-5xl font-serif text-white mb-6">{cta.heading}</h2>
            {cta.text && <p className="text-base md:text-lg text-white/75 font-light leading-relaxed mb-10">{cta.text}</p>}
            {cta.button && cta.link && (
              <Link
                href={cta.link}
                className="inline-flex items-center justify-center px-10 py-4 bg-white text-brand-text text-sm font-medium tracking-widest uppercase hover:bg-brand-accent hover:text-white transition-colors"
              >
                {cta.button}
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
