import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "PoultryCare — Smart Poultry Farm & IoT Monitoring",
  description: "Centralized multi-tenant agribusiness operations, environmental telemetry, and supply traceability platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased selection:bg-forest-100 selection:text-forest-900">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
