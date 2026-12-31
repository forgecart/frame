import type { Metadata } from "next";
import type { ReactNode } from "react";

import { NAME } from "@frame/ui/name.ts";

export const metadata: Metadata = { title: NAME };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
