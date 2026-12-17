const MAX_CACHED_IMAGES = 24;

const pinned = new Map<string, HTMLImageElement>();
const loaded = new Map<string, HTMLImageElement>();
const pending = new Map<string, Promise<HTMLImageElement>>();

function isPinned(src: string) {
  return src.startsWith("/spines.webp") || src.startsWith("/logos.webp");
}

function touch(src: string, img: HTMLImageElement) {
  if (isPinned(src)) {
    pinned.set(src, img);
    return;
  }
  loaded.delete(src);
  loaded.set(src, img);
  while (loaded.size > MAX_CACHED_IMAGES) {
    const oldest = loaded.keys().next().value;
    if (oldest === undefined) break;
    loaded.delete(oldest);
    pending.delete(oldest);
  }
}

export function loadImage(src: string) {
  const existing = loadedImage(src);
  if (existing) return Promise.resolve(existing);

  let image = pending.get(src);
  if (!image) {
    const img = new Image();
    img.decoding = "async";
    img.src = src;
    image = img.decode().then(() => {
      touch(src, img);
      return img;
    });
    image.catch(() => pending.delete(src));
    pending.set(src, image);
  }
  return image;
}

export function loadedImage(src: string) {
  const pin = pinned.get(src);
  if (pin) return pin;
  const img = loaded.get(src);
  if (img) {
    // Refresh LRU position
    loaded.delete(src);
    loaded.set(src, img);
  }
  return img;
}
