import type { Metadata, Viewport } from "next";
import "./approved-fonts.css";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://plumbersoncallcorp.com"),
  title: "Plumbers on Call Corp | 24/7 Plumbing Service",
  description:
    "Reliable residential and commercial plumbing service, available 24/7. Call Plumbers on Call Corp at (781) 299-5011.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Plumbers on Call Corp | 24/7 Plumbing Service",
    description:
      "Residential and commercial plumbing service available 24/7. Call Plumbers on Call Corp at (781) 299-5011.",
    url: "/",
    siteName: "Plumbers on Call Corp",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#f3eee5",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preload" href="/fonts/cormorant-garamond-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/manrope-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
