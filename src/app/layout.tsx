import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Nav from "@/components/Nav";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Glowleaf Creator Outreach",
  description: "Upload a creator roster and let the outreach assistant lock every collaboration within the approved budget.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <Nav />
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6">{children}</main>
        <footer className="border-t border-gray-200/70 mt-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 text-xs text-gray-500 flex flex-wrap items-center justify-between gap-2">
            <span>Glowleaf Skincare · Creator outreach assistant</span>
            <span>The AI reads replies · the rules decide fees · the manager decides exceptions</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
