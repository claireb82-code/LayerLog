import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Layer Log",
    short_name: "Layer Log",
    start_url: "/log",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0c4a6e",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
