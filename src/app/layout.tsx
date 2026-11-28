import type { Metadata } from "next";
import { Inter, Cormorant_Garamond } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { WhatsAppButton } from "@/components/common/WhatsAppButton";
import { MobileMenu } from "@/components/navigation/MobileMenu";
import { SearchDrawer } from "@/components/navigation/SearchDrawer";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { CartProvider } from "@/components/cart/CartProvider";
import { getCurrentUser } from "@/lib/auth";
import { getCart } from "@/api/cart";
import { getLocale } from "@/lib/i18n/server";
import { dirFor } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { I18nProvider } from "@/components/i18n/I18nProvider";

import { Toaster } from 'sonner';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://www.bossperfumes.com"),
  title: "Boss Perfumes | Luxury Fragrances",
  description: "Discover the luxury collection of Boss Perfumes. Premium, editorial, and timeless.",
  icons: {
    icon: "/fav icon.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const tokenPayload = await getCurrentUser();
  const isAuthenticated = !!tokenPayload;
  const initialCart = await getCart();
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      dir={dirFor(locale)}
      className={`${inter.variable} ${cormorant.variable} h-full antialiased scroll-smooth`}
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="min-h-full flex flex-col selection:bg-brand-accent selection:text-white">
        <I18nProvider locale={locale} dictionary={getDictionary(locale)}>
          <AuthProvider isAuthenticated={isAuthenticated}>
            <CartProvider initialCart={initialCart}>
              <Header locale={locale} />
              <MobileMenu />
              <SearchDrawer />
              <CartDrawer />
              <main className="flex-1">{children}</main>
              <Footer />
              <WhatsAppButton />
            </CartProvider>
          </AuthProvider>
        </I18nProvider>
        <Toaster 
          position="top-center" 
          toastOptions={{
            style: { background: '#111111', color: '#fff', border: 'none', borderRadius: '8px' },
            duration: 2500,
          }} 
        />
      </body>
    </html>
  );
}
