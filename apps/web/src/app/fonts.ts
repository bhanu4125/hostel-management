import { Fraunces, Inter } from "next/font/google";

/** UI sans: crisp, neutral, excellent at small sizes. */
export const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

/** Display serif: warm, editorial, hospitality-grade headings. */
export const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});
