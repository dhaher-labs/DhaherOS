import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "BLACKHORNET NEXUS — Unified Autonomous Command Center",
  description:
    "31 open-source agent frameworks fused into one browser-native multi-agent system. Adversarial council, live recon, evolution ledger. Zero backend — Vercel-ready.",
  keywords: [
    "multi-agent",
    "AI council",
    "BlackHornet",
    "autonomous agents",
    "Next.js",
    "serverless",
  ],
  authors: [{ name: "Dhaher Labs" }],
  icons: {
    icon: "/hornet.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
