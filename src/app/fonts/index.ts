import localFont from "next/font/local";

// Self-hosted so that builds do not depend on Google Fonts. Each file is the
// variable font Google serves for that character set.

const plusJakartaSans = localFont({
  src: "./plus-jakarta-sans-latin.woff2",
  weight: "400 700",
  variable: "--font-jakarta",
  display: "swap",
  adjustFontFallback: "Arial",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

const heeboHebrew = localFont({
  src: "./heebo-hebrew.woff2",
  weight: "400 700",
  variable: "--font-heebo-hebrew",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0307-0308, U+0590-05FF, U+200C-2010, U+20AA, U+25CC, U+FB1D-FB4F",
    },
  ],
});

const heeboLatin = localFont({
  src: "./heebo-latin.woff2",
  weight: "400 700",
  variable: "--font-heebo",
  display: "swap",
  adjustFontFallback: "Arial",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

export const fontVariables = `${plusJakartaSans.variable} ${heeboHebrew.variable} ${heeboLatin.variable}`;
