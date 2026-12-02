import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Облік",
    short_name: "Облік",
    start_url: "/",
    display: "standalone",
    background_color: "#f4f3ef",
    theme_color: "#13795b",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png" },
      { src: "/icons/512", sizes: "512x512", type: "image/png" },
    ],
  };
}
