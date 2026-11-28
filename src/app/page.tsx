import { Hero } from "@/components/hero/Hero";
import { HeroBanner } from "@/components/hero/HeroBanner";
import { EditorialStatement } from "@/components/hero/EditorialStatement";
import { FeaturedProducts } from "@/components/collection/FeaturedProducts";
import { ShopByCategory } from "@/components/categories/ShopByCategory";
import { NewArrivals } from "@/components/collection/NewArrivals";
import { LuxuryCampaignBanner } from "@/components/hero/LuxuryCampaignBanner";
import { BestSellers } from "@/components/collection/BestSellers";
import { ShopByFragrance } from "@/components/home/ShopByFragrance";
import { BrandStory } from "@/components/hero/BrandStory";
import { InstagramGallery } from "@/components/collection/InstagramGallery";
import { BrandMarquee } from "@/components/brands/BrandMarquee";

import { getHomepageACF, getHeroSettings } from "@/lib/wordpress";

const BRANDS = [
  { id: "guerlain", name: "Guerlain", logo: "/brands/Guerlain.avif" },
  { id: "amouage", name: "Amouage", logo: "/brands/amouage_edited.avif" },
  { id: "creed", name: "Creed", logo: "/brands/creed.avif" },
  { id: "dunhill", name: "Dunhill", logo: "/brands/dunhill.avif" },
  { id: "armani", name: "Giorgio Armani", logo: "/brands/giorgio armani.avif" },
  { id: "gucci", name: "Gucci", logo: "/brands/gucci.avif" },
  { id: "guess", name: "Guess", logo: "/brands/guess.avif" },
  { id: "jeanpaul", name: "Jean Paul", logo: "/brands/jean paul.avif" },
  { id: "lancome", name: "Lancome", logo: "/brands/lancome.avif" },
  { id: "nishane", name: "Nishane", logo: "/brands/nishane.avif" },
  { id: "pacorabanne", name: "Paco Rabanne", logo: "/brands/paco rabanne.avif" },
];

export default async function Home() {
  const [acfData, hero] = await Promise.all([getHomepageACF(), getHeroSettings()]);

  // Chosen in WordPress under Hero Banner → Display Settings. "banner" with no published
  // slides falls back to the split hero so the top of the page is never empty by accident.
  const heroSection =
    hero.mode === "hidden" ? (
      <div className="h-20" aria-hidden="true" /> // keeps the next section clear of the fixed header
    ) : hero.mode === "banner" && hero.slides.length > 0 ? (
      <HeroBanner slides={hero.slides} intervalSeconds={hero.intervalSeconds} />
    ) : (
      <Hero data={acfData} />
    );

  return (
    <div className="flex flex-col">
      {heroSection}
      <EditorialStatement />
      <FeaturedProducts />
      <BrandMarquee brands={BRANDS} />
      <ShopByCategory />
      <NewArrivals />
      <ShopByFragrance />
      <LuxuryCampaignBanner data={acfData} />
      <BestSellers data={acfData} />
      <BrandStory />
      <InstagramGallery />
    </div>
  );
}
