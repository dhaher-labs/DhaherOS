import type { Metadata, Viewport } from "next";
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
  title: "DHAHER-OS CONTROL PLANE — Blackhornet Nexus Runtime",
  description:
    "DhaherOS control plane (Personal / Project / Institution OS) di atas runtime multi-agent Blackhornet Nexus. Role registry 595 roles / 27 divisi, mission pipeline dengan bukti, dan roadmap DhaherOS v1.5.",
  keywords: [
    "DhaherOS",
    "control plane",
    "role registry",
    "multi-agent",
    "AI council",
    "BlackHornet Nexus",
    "autonomous agents",
    "Next.js",
  ],
  authors: [{ name: "Dhaher Labs" }],
  icons: {
    icon: "/hornet.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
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
