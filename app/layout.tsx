import type { Metadata, Viewport } from "next";
import Script from "next/script";
import Providers from "./providers";
import "./globals.css";
import "./battle.css";

const analyticsEndpoint = process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT?.replace(
  /\/$/,
  ""
);
const analyticsWebsiteId = process.env.NEXT_PUBLIC_ANALYTICS_WEBSITE_ID;

export const metadata: Metadata = {
  title: "Fantasy Tower Defense",
  description: "A painterly fantasy tower defense game built with Next.js.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
        {analyticsEndpoint && analyticsWebsiteId ? (
          <Script
            defer
            src={`${analyticsEndpoint}/umami`}
            data-website-id={analyticsWebsiteId}
            strategy="afterInteractive"
          />
        ) : null}
      </body>
    </html>
  );
}
