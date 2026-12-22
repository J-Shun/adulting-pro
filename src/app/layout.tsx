import type { Metadata } from "next";
import { Geist, Geist_Mono, Huninn } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Headings and the date stickers only: a rounded Taiwanese face (jf
// open 粉圓) with Traditional Chinese glyphs. next/font serves the files
// from this site, so visitors' browsers never contact Google. No subset
// lists the CJK glyphs, so nothing is preloaded: the browser fetches only
// the unicode-range slices a page shows.
const huninn = Huninn({
  variable: "--font-huninn",
  weight: "400",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: "超越初級大人｜Adulting Pro",
    template: "%s｜超越初級大人",
  },
  description:
    "把重要但容易忘記的生活責任，轉化為低維護成本的提醒、查找與追蹤系統。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-Hant-TW"
      className={`${geistSans.variable} ${geistMono.variable} ${huninn.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
