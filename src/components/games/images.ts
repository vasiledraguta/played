const pending = new Map<string, Promise<HTMLImageElement>>();

function isSprite(src: string) {
  return src.startsWith("/spines.webp") || src.startsWith("/logos.webp");
}

export function loadImage(src: string) {
  let image = pending.get(src);
  if (!image) {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    image = img.decode().then(
      () => {
        if (!isSprite(src)) pending.delete(src);
        return img;
      },
      (error) => {
        pending.delete(src);
        throw error;
      }
    );
    pending.set(src, image);
  }
  return image;
}
