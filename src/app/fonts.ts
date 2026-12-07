import localFont from "next/font/local";

/** Inter (OFL) for text, from the files kept in src/assets/fonts. */
export const inter = localFont({
  src: [
    { path: "../assets/fonts/inter-latin-400-normal.woff", weight: "400", style: "normal" },
    { path: "../assets/fonts/inter-latin-600-normal.woff", weight: "600", style: "normal" },
  ],
  variable: "--font-inter",
  display: "swap",
});

/** Outfit (OFL) for headings and the wordmark. Scripture card images keep Fraunces (src/lib/cards). */
export const outfit = localFont({
  src: [{ path: "../assets/fonts/outfit-latin-600-normal.woff", weight: "600", style: "normal" }],
  variable: "--font-outfit",
  display: "swap",
});
