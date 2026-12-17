import type { MetadataRoute } from "next";

/** Web app manifest: installable PWA shell served at /manifest.webmanifest. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hostel Management System",
    short_name: "HMS Hostel",
    description: "Warm, editorial operations for hostel residency, mess, fees and complaints.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#FAF8F5",
    theme_color: "#171412",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
