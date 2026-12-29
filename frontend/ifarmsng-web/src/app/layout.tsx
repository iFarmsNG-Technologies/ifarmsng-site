import type { Metadata, Viewport } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "./globals.css";
import { companyName, siteUrl } from "@/data/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "iFarmsNG | Growing Africa's Future",
  description:
    "iFarmsNG Agro Business Technology Ltd combines agricultural expertise, innovation and technology to create sustainable value across the agricultural value chain.",
  openGraph: {
    type: "website",
    title: "iFarmsNG | Growing Africa's Future",
    description: "Agriculture. Innovation. Opportunity. Everyone Eats.",
    siteName: companyName,
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#123D2A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
