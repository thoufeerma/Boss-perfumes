import Link from "next/link";
import Image from "next/image";
import { MerchantInformation } from "@/components/common/MerchantInformation";
import { getLocale } from "@/lib/i18n/server";
import { getDictionary } from "@/lib/i18n/dictionaries";

export async function Footer() {
  const t = getDictionary(await getLocale());

  return (
    <footer className="bg-brand-bg-secondary pt-24 pb-12 px-6 lg:px-12 border-t border-brand-border">
      <div className="mx-auto max-w-7xl grid grid-cols-2 md:grid-cols-12 gap-y-12 gap-x-6 sm:gap-x-8 md:gap-8 mb-24">
        {/* Brand & Newsletter col */}
        <div className="col-span-2 md:col-span-4">
          <p className="text-sm font-medium uppercase tracking-widest text-brand-text mb-6">
            {t.footer.newsletterPitch}
          </p>
          <form className="flex border-b border-brand-border pb-2 group mb-8">
            <input 
              type="email" 
              placeholder={t.footer.emailPlaceholder} 
              className="bg-transparent flex-1 focus:outline-none placeholder:text-brand-text-muted text-brand-text"
            />
            <button type="submit" className="p-2 text-brand-text group-hover:text-brand-accent transition-colors">
              <span className="sr-only">{t.footer.subscribe}</span>
              →
            </button>
          </form>
          <div className="mt-12">
            <Link href="/" className="inline-block">
              <Image
                src="/black logo.png"
                alt="Boss Perfumes"
                width={140}
                height={48}
                className="h-10 md:h-14 w-auto object-contain"
                style={{ width: "auto" }}
              />
            </Link>
          </div>
        </div>

        {/* Links Col 1: Shop */}
        <div className="col-span-1 md:col-span-2">
          <h4 className="text-sm font-medium uppercase tracking-widest text-brand-text mb-6">{t.footer.shop}</h4>
          <ul className="flex flex-col gap-3.5">
            <li><Link href="/collections" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.footer.allPerfumes}</Link></li>
            <li><Link href="/collections/men" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.footer.mens}</Link></li>
            <li><Link href="/collections/women" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.footer.womens}</Link></li>
            <li><Link href="/collections/unisex" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.footer.unisex}</Link></li>
            <li><Link href="/collections/luxury" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.nav.luxury}</Link></li>
            <li><Link href="/collections/offers" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.nav.offers}</Link></li>
            <li><Link href="/brands" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.nav.brands}</Link></li>
          </ul>
        </div>

        {/* Links Col 2: Support */}
        <div className="col-span-1 md:col-span-2">
          <h4 className="text-sm font-medium uppercase tracking-widest text-brand-text mb-6">{t.footer.support}</h4>
          <ul className="flex flex-col gap-3.5">
            <li><Link href="/terms" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.policies.terms}</Link></li>
            <li><Link href="/privacy" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.policies.privacy}</Link></li>
            <li><Link href="/refund" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.policies.refund}</Link></li>
            <li><Link href="/returns" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.policies.requestReturn || "Request Return"}</Link></li>
            <li><Link href="/shipping" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.policies.shipping}</Link></li>
            <li><Link href="/contact" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.footer.contactUs}</Link></li>
            <li><Link href="/our-boutique" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.nav.boutique || "Our Boutique"}</Link></li>
            <li><Link href="/blog" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.footer.blog}</Link></li>
            <li><Link href="/sitemap" className="text-sm text-brand-text-muted hover:text-brand-text transition-colors">{t.footer.sitemap}</Link></li>
          </ul>
        </div>

        {/* Merchant Info Col */}
        <div className="col-span-2 md:col-span-4">
          <MerchantInformation />
        </div>
      </div>

      <div className="mx-auto max-w-7xl flex flex-col items-center">
        
        <div className="w-full flex flex-col md:flex-row justify-between items-center gap-6 pt-8 border-t border-brand-border">
          <p className="text-brand-text-muted text-sm">
            © 2026 Boss General Trading LLC. All Rights Reserved.
          </p>
          <div className="flex items-center gap-6 text-brand-text-muted">
            <a 
              href="https://www.instagram.com" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="hover:text-brand-text transition-colors"
              aria-label="Instagram"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>
            </a>
            <a 
              href="https://www.facebook.com" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="hover:text-brand-text transition-colors"
              aria-label="Facebook"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg>
            </a>
            <a 
              href="https://twitter.com" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="hover:text-brand-text transition-colors"
              aria-label="Twitter"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z"></path></svg>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
