import type { ImageMetadata } from "astro";

const images = import.meta.glob<ImageMetadata>("/src/assets/art/*/*.webp", {
  eager: true,
  import: "default",
});

export function artUrl(id: string, piece: string) {
  const image = images[`/src/assets/art/${id}/${piece}.webp`];
  if (!image) {
    throw new Error(`Artwork missing: ${id}/${piece}. Run "bun run art".`);
  }
  return image.src;
}
