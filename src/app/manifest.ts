import type { MetadataRoute } from "next";

// Makes the iPhone home-screen shortcut a real standalone app: the whole site
// is "in scope", so iOS never shows its URL bar on top (which used to push the
// header down and leave a gap when coming back to the homepage).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Quadricount",
    short_name: "Quadricount",
    description: "Split expenses with friends and groups",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fbf8f4",
    theme_color: "#fbf8f4",
    icons: [{ src: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  };
}
