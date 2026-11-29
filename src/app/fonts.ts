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

/** Fraunces (OFL) for headings and the wordmark. */
export const fraunces = localFont({
  src: [
    { path: "../assets/fonts/fraunces-latin-600-normal.woff", weight: "600", style: "normal" },
    { path: "../assets/fonts/fraunces-latin-600-italic.woff", weight: "600", style: "italic" },
  ],
  variable: "--font-fraunces",
  display: "swap",
});
