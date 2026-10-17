import type { Metadata, Viewport } from "next";
import { Geist_Mono, Literata, Onest } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { getDictionary, getLocale } from "@/lib/i18n/server";

// Onest for everything you read and tap; Literata for titles and recipe names.
const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin", "cyrillic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "cyrillic"],
});

const literata = Literata({
  variable: "--font-literata",
  subsets: ["latin", "cyrillic"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return {
    title: "da chef",
    description: t.meta.description,
    applicationName: "da chef",
    appleWebApp: { title: "da chef", statusBarStyle: "default" },
  };
}

// Pinch-zoom stays available; fields are 16px so iOS doesn't zoom in on focus.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fff7ec",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();

  return (
    <html
      lang={locale}
      className={`${onest.variable} ${geistMono.variable} ${literata.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-cream font-sans text-ink antialiased">
        <Providers locale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
