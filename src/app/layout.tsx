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
      <body className="min-h-full font-sans">
        <Nav />
        <div className="lg:pl-72 min-h-screen flex flex-col">
          <main className="flex-1 w-full max-w-[1500px] mx-auto px-4 sm:px-6 lg:pr-6 lg:pl-2 py-4 lg:py-4">{children}</main>
          <footer className="px-4 sm:px-6 lg:pl-2 pb-6 text-xs text-muted flex flex-wrap items-center justify-between gap-2 max-w-[1500px] w-full mx-auto">
            <span>Glowleaf Skincare · Creator outreach assistant</span>
            <span>The AI reads replies · the rules decide fees · the manager decides exceptions</span>
          </footer>
        </div>
      </body>
    </html>
  );
}
