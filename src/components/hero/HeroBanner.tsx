"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getImageProps } from "next/image";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HeroBannerSlide } from "@/lib/wordpress";

interface HeroBannerProps {
  slides: HeroBannerSlide[];
  intervalSeconds: number;
}

/**
 * Full-width, clickable homepage banner managed in WordPress (Hero Banner → Banner Slides).
 * One slide shows as a static banner; several rotate automatically.
 *
 * Slides keep one fixed shape so the page does not jump between slides: 12:5 on desktop
 * (1920 × 800 artwork) and, when staff have uploaded any mobile artwork, 4:5 on phones
 * (1080 × 1350). Images are cropped from the centre if they are a different shape.
 */
export function HeroBanner({ slides, intervalSeconds }: HeroBannerProps) {
  const hasMultiple = slides.length > 1;
  // Created once; Embla compares plugin options, so a stable instance avoids re-inits.
  const [plugins] = useState(() =>
    hasMultiple
      ? [Autoplay({ delay: intervalSeconds * 1000, stopOnInteraction: false, stopOnMouseEnter: true })]
      : []
  );
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: hasMultiple, active: hasMultiple }, plugins);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const onSelect = useCallback(() => {
    if (emblaApi) setSelectedIndex(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);
    // Respect "reduce motion": no automatic rotation, arrows and dots still work.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      emblaApi.plugins().autoplay?.stop();
    }
    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi, onSelect]);

  const anyMobileArtwork = slides.some((s) => s.mobile);

  return (
    // pt-20 clears the fixed header (h-20) so it never covers the artwork.
    <section
      className="relative w-full pt-20 bg-brand-bg-secondary group/banner"
      aria-roledescription={hasMultiple ? "carousel" : undefined}
      aria-label="Featured"
    >
      <div className="overflow-hidden" ref={emblaRef}>
        <div className="flex">
          {slides.map((slide, index) => (
            <div
              key={slide.id || index}
              className="relative min-w-0 flex-[0_0_100%]"
              role={hasMultiple ? "group" : undefined}
              aria-roledescription={hasMultiple ? "slide" : undefined}
              aria-label={hasMultiple ? `${index + 1} of ${slides.length}` : undefined}
            >
              <SlideLink slide={slide}>
                <BannerPicture slide={slide} priority={index === 0} tallOnMobile={anyMobileArtwork} />
              </SlideLink>
            </div>
          ))}
        </div>
      </div>

      {hasMultiple && (
        <>
          <button
            type="button"
            onClick={() => emblaApi?.scrollPrev()}
            aria-label="Previous slide"
            className="hidden md:flex absolute left-4 top-[calc(50%+2.5rem)] -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full bg-white/80 text-brand-text shadow-sm opacity-0 group-hover/banner:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-white"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => emblaApi?.scrollNext()}
            aria-label="Next slide"
            className="hidden md:flex absolute right-4 top-[calc(50%+2.5rem)] -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full bg-white/80 text-brand-text shadow-sm opacity-0 group-hover/banner:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-white"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-2">
            {slides.map((slide, index) => (
              <button
                key={slide.id || index}
                type="button"
                onClick={() => emblaApi?.scrollTo(index)}
                aria-label={`Go to slide ${index + 1}`}
                aria-current={index === selectedIndex ? "true" : undefined}
                className={cn(
                  "h-2 rounded-full transition-all duration-300 shadow-sm",
                  index === selectedIndex ? "w-6 bg-white" : "w-2 bg-white/60 hover:bg-white/90"
                )}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function SlideLink({ slide, children }: { slide: HeroBannerSlide; children: React.ReactNode }) {
  if (!slide.link) return <>{children}</>;

  const label = slide.alt || undefined;
  const isInternal = slide.link.startsWith("/");

  if (isInternal && !slide.newTab) {
    return (
      <Link href={slide.link} aria-label={label} className="block">
        {children}
      </Link>
    );
  }
  return (
    <a
      href={slide.link}
      aria-label={label}
      className="block"
      {...(slide.newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}

function BannerPicture({
  slide,
  priority,
  tallOnMobile,
}: {
  slide: HeroBannerSlide;
  priority: boolean;
  tallOnMobile: boolean;
}) {
  const common = { alt: slide.alt, sizes: "100vw", priority };
  const desktop = getImageProps({
    ...common,
    src: slide.desktop.url,
    width: slide.desktop.width || 1920,
    height: slide.desktop.height || 800,
  }).props;
  const mobile = slide.mobile
    ? getImageProps({
        ...common,
        src: slide.mobile.url,
        width: slide.mobile.width || 1080,
        height: slide.mobile.height || 1350,
      }).props
    : null;

  // The <source> elements carry the srcSet (none when images are unoptimized).
  const { srcSet: desktopSrcSet, ...imgProps } = desktop;

  return (
    <picture
      className={cn(
        "block w-full overflow-hidden",
        tallOnMobile ? "aspect-[4/5] md:aspect-[12/5]" : "aspect-[12/5]"
      )}
    >
      {mobile && <source media="(max-width: 767px)" srcSet={mobile.srcSet || mobile.src} />}
      <source media="(min-width: 768px)" srcSet={desktopSrcSet || desktop.src} />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from imgProps */}
      <img {...imgProps} className="h-full w-full object-cover object-center" />
    </picture>
  );
}
