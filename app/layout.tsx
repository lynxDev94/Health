import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";

import { ThemeProvider } from "@/components/theme-provider";
import { META_BACKGROUND } from "@/lib/theme/meta-colors";

import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const barlowCondensed = Barlow_Condensed({
  variable: "--font-barlow-condensed",
  subsets: ["latin"],
  weight: ["700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Health",
  description: "Workouts, food, habits and a coach that knows all of it.",
  robots: { index: false, follow: false },
  // iOS "Add to Home Screen": full screen, content under the status bar (safe-area
  // padding in the layouts keeps it clear of the notch).
  appleWebApp: {
    capable: true,
    title: "Health",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: META_BACKGROUND.dark },
    { media: "(prefers-color-scheme: light)", color: META_BACKGROUND.light },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${barlowCondensed.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="min-h-full">
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
        >
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
