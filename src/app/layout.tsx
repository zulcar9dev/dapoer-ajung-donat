import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "./providers";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ??
      process.env.NEXT_PUBLIC_APP_URL ??
      "http://localhost:3000"
  ),
  title: {
    default: "Dapoer Ajung",
    template: "%s | Dapoer Ajung",
  },
  description:
    "Aplikasi pencatatan penjualan, stok, dan pesanan Dapoer Ajung.",
  applicationName: "Dapoer Ajung",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Dapoer Ajung",
    statusBarStyle: "default",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    title: "Dapoer Ajung",
    description:
      "Aplikasi pencatatan penjualan, stok, dan pesanan Dapoer Ajung.",
    images: ["/brand/dapoer-ajung.png"],
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#4F5E12",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-[100dvh] bg-background text-foreground">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
