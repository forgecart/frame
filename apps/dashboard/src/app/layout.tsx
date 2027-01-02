import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Toast } from "@frame/ui/atom/toast/toast.tsx";
import { NAME } from "@frame/ui/name.ts";
import { FIRST_LOOK } from "@frame/ui/service/first-look.ts";
import "@frame/ui/styles.css";

import { sampleOfRequest } from "../data/data-of-request.ts";
import { Providers } from "./providers.ts";

export const metadata: Metadata = {
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    // The script in the head writes on <html> what no server knows, so the two differ on purpose.
    <html lang="en" className="group group/html" suppressHydrationWarning>
      <head>
        {/* Not in `metadata`: Next.js would write that title over the name of the open page. */}
        <title>{NAME}</title>
        <script>{FIRST_LOOK}</script>
      </head>
      <body>
        <Providers
          sample={await sampleOfRequest()}
          guide={process.env.FRAME_HOME_GUIDE === "1"}
        >
          {children}
          <Toast />
        </Providers>
      </body>
    </html>
  );
}
