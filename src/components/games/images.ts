const pending = new Map<string, Promise<HTMLImageElement>>();
const loaded = new Map<string, HTMLImageElement>();

export function loadImage(src: string) {
  let image = pending.get(src);
  if (!image) {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    image = img.decode().then(() => {
      loaded.set(src, img);
      return img;
    });
    image.catch(() => pending.delete(src));
    pending.set(src, image);
  }
  return image;
}

export function loadedImage(src: string) {
  return loaded.get(src);
}
