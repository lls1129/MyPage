import type { MetadataRoute } from "next";

/** The icon and name on a phone's home screen. From there the site opens in
 *  the browser, like any other time. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "my world",
    short_name: "my world",
    start_url: "/",
    display: "browser",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      // Android may cut this one to a circle.
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
