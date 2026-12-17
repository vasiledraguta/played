import { ClampToEdgeWrapping, SRGBColorSpace, Texture } from "three";

const COVER_WIDTH = 720;
const COVER_HEIGHT = 1008;
const COVER_ASPECT = COVER_WIDTH / COVER_HEIGHT;

export function coverTexture(img: HTMLImageElement) {
  const map = new Texture(img);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  map.wrapS = ClampToEdgeWrapping;
  map.wrapT = ClampToEdgeWrapping;
  const iw = img.naturalWidth || img.width || COVER_WIDTH;
  const ih = img.naturalHeight || img.height || COVER_HEIGHT;
  const imgAspect = iw / ih;
  if (imgAspect > COVER_ASPECT) {
    const rx = COVER_ASPECT / imgAspect;
    map.repeat.set(rx, 1);
    map.offset.set((1 - rx) / 2, 0);
  } else if (imgAspect < COVER_ASPECT) {
    const ry = imgAspect / COVER_ASPECT;
    map.repeat.set(1, ry);
    map.offset.set(0, (1 - ry) / 2);
  }
  map.needsUpdate = true;
  return map;
}
