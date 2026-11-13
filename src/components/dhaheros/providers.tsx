"use client";

/**
 * DhaherOS Control Center — client-side providers.
 * Wires TanStack Query, next-themes, and Sonner toasts (glass-styled,
 * top-right, auto-dismiss ~4s per shell spec).
 */
import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { Toaster as SonnerToaster } from "sonner";

export function DhaherOSProviders({
  children,
}: {
  children: React.ReactNode;
}) {
  const [client] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: 1,
            staleTime: 4_000,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={client}>
      <ThemeProvider
        attribute="class"
        defaultTheme="dark"
        enableSystem={false}
        disableTransitionOnChange
      >
        {children}
        <SonnerToaster
          position="top-right"
          closeButton
          duration={4000}
          toastOptions={{
            classNames: {
              toast:
                "glass !bg-[rgba(10,16,21,0.78)] !border-white/10 !text-[rgba(255,255,255,0.92)] !rounded-xl",
              description: "!text-[rgba(255,255,255,0.65)]",
              actionButton: "!bg-teal-500/20 !text-teal-200",
              cancelButton: "!bg-white/10 !text-white/80",
            },
          }}
        />
      </ThemeProvider>
    </QueryClientProvider>
  );
}
