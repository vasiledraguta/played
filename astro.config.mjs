// @ts-check
import { defineConfig, fontProviders } from "astro/config";

import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";

import react from "@astrojs/react";

// https://astro.build/config
export default defineConfig({
  site: "https://games.draguta.dev",
  trailingSlash: "never",
  devToolbar: {
    enabled: true,
    placement: "bottom-right",
  },
  integrations: [sitemap(), react()],

  fonts: [
    {
      provider: fontProviders.local(),
      name: "Inter",
      cssVariable: "--font-inter",
      options: {
        variants: [
          {
            src: ["./src/assets/fonts/InterVariable.woff2"],
            weight: "100 900",
            style: "normal",
          },
        ],
      },
      fallbacks: [
        "ui-sans-serif",
        "system-ui",
        "-apple-system",
        "BlinkMacSystemFont",
        "Segoe UI",
        "Roboto",
        "Helvetica Neue",
        "Arial",
        "sans-serif",
      ],
    },
    {
      provider: fontProviders.google(),
      name: "Newsreader",
      cssVariable: "--font-newsreader",
      weights: ["300 500"],
      styles: ["italic"],
      subsets: ["latin", "latin-ext"],
      fallbacks: ["ui-serif", "Charter", "Iowan Old Style", "Georgia", "serif"],
    },
    {
      provider: fontProviders.google(),
      name: "JetBrains Mono",
      cssVariable: "--font-jetbrains-mono",
      weights: ["400"],
      styles: ["normal"],
      subsets: ["latin", "latin-ext"],
      fallbacks: [
        "ui-monospace",
        "SFMono-Regular",
        "SF Mono",
        "Menlo",
        "Consolas",
        "monospace",
      ],
    },
  ],

  image: {
    domains: [
      "shared.akamai.steamstatic.com",
      "upload.wikimedia.org",
      "cdn2.unrealengine.com",
      "store-images.s-microsoft.com",
      "image.api.playstation.com",
      "gmedia.playstation.com",
      "static.wikia.nocookie.net",
    ],
  },

  vite: {
    plugins: [tailwindcss()],
    optimizeDeps: {
      include: ["react-dom/client"],
    },
  },
});
