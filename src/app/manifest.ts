import type { MetadataRoute } from "next";
import { dictionaries, DEFAULT_LOCALE } from "@/lib/i18n/dictionaries";

// Makes the app installable: "Add to Home Screen" gives a full-screen da chef with the hat icon.
// Also the groundwork for a Google Play listing (a Trusted Web Activity wraps this).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "da chef",
    short_name: "da chef",
    description: dictionaries[DEFAULT_LOCALE].meta.description,
    lang: DEFAULT_LOCALE,
    start_url: "/recipes",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fff7ec",
    theme_color: "#fff7ec",
    categories: ["food", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
