import type { Metadata } from "next";
import type { ReactNode } from "react";

import { NAME } from "@frame/ui/name.ts";

import { Providers } from "./providers.ts";

export const metadata: Metadata = {
  title: NAME,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="group group/html">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
