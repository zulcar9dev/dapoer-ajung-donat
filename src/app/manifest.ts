import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Dapoer Ajung",
    short_name: "Dapoer Ajung",
    description:
      "Pencatatan penjualan, stok, dan pesanan Dapoer Ajung.",
    start_url: "/",
    display: "standalone",
    background_color: "#FDF7F0",
    theme_color: "#4F5E12",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
