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
  title: "Dhaher OS — Control Plane",
  description:
    "DhaherOS control plane desktop shell: dispatch and inspect tasks (with hang/resume), manage providers, knowledge, memory, events, schedules and orgs — served over the :3031 gateway. Shell design adapted from Herald OS (MIT © Luke The Dev).",
  keywords: [
    "Dhaher OS",
    "DhaherOS",
    "control plane",
    "task hang resume",
    "multi-agent",
    "desktop shell",
    "Herald OS",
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
