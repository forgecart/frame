import type { Metadata } from "next";
import type { ReactNode } from "react";

import { NAME } from "@frame/ui/name.ts";

import "./globals.css";

export const metadata: Metadata = { title: NAME };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-base-200 text-base-content antialiased">
        <main className="mx-auto max-w-6xl px-4 py-10">{children}</main>
        <footer className="footer footer-horizontal mt-8 items-center border-t border-base-300 bg-base-100 px-6 py-8 text-sm text-base-content/60 sm:px-10">
          <aside>
            <p className="font-medium text-base-content">{NAME}</p>
          </aside>
        </footer>
      </body>
    </html>
  );
}
