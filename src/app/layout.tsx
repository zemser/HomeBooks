import type { Metadata } from "next";

import { Toaster } from "@/components/ui/toaster";
import { PRODUCT_NAME } from "@/lib/brand";

import { fontVariables } from "./fonts";
import "./fonts/extended.css";
import "./globals.css";

export const metadata: Metadata = {
  title: PRODUCT_NAME,
  description: "Private household money for the people who live here.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={fontVariables}
    >
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
