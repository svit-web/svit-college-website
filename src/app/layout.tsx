import type { Metadata } from "next";
import { Fraunces, Instrument_Sans, Inter, Playfair_Display } from "next/font/google";
import Script from "next/script";
import { Toaster } from "sonner";
import { NavigationSpinner } from "@/components/site-next/NavigationSpinner";
import { getFontScaleInitScript } from "@/lib/font-scale";
import {
  DEFAULT_MISC,
  DEFAULT_CONTACT,
  getMiscSettings,
  getContactInfo,
} from "@/lib/site-settings.functions";
import { SITE_URL_OBJ, siteOpenGraph, siteName } from "@/lib/seo";
import "./globals.css";

const GA4_ID = process.env.NEXT_PUBLIC_GA4_ID;

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-admin-sans",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-admin-display",
});

// Public-site faces. globals.css swaps them in wherever `.site-root` is on the
// page; the admin panel keeps Inter + Playfair Display.
const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-site-sans",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-site-display",
});

// openGraph deliberately has no title/description: Next fills them from each
// page's own title/description. The default description is admin-editable
// (Settings → Site Meta Description).
export async function generateMetadata(): Promise<Metadata> {
  const [misc, contactInfo] = await Promise.all([
    getMiscSettings().catch(() => DEFAULT_MISC),
    getContactInfo().catch(() => DEFAULT_CONTACT),
  ]);
  return {
    metadataBase: SITE_URL_OBJ,
    title: siteName(contactInfo.full_name),
    description: misc.meta_description || DEFAULT_MISC.meta_description,
    openGraph: await siteOpenGraph(misc, contactInfo.full_name),
    twitter: { card: "summary_large_image" },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${playfair.variable} ${instrumentSans.variable} ${fraunces.variable}`}
      suppressHydrationWarning
    >
      <head>
        <Script
          id="font-scale-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: getFontScaleInitScript() }}
        />
      </head>
      <body className="antialiased" suppressHydrationWarning>
        {children}
        <NavigationSpinner />
        <Toaster position="top-right" richColors />
        {GA4_ID && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA4_ID}`}
              strategy="afterInteractive"
            />
            <Script id="ga4-init" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${GA4_ID}');`}
            </Script>
          </>
        )}
      </body>
    </html>
  );
}
