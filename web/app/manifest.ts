import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "WireCross",
    short_name: "WireCross",
    description: "Learn how hardware gets hacked and how to fix it, a few minutes a day.",
    start_url: "/path",
    display: "standalone",
    background_color: "#0A0B0A",
    theme_color: "#121512",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
