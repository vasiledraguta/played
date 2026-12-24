import sharp from "sharp";
import { cropAt } from "./crop";
import { readLogo, withShadow } from "./logo";

const SCAN = 1052;
const LABEL = 1024;
const LOGO = { width: 560, height: 210, centre: 235 };
const SUBJECT = 0.7;

export async function scannedDisc(source: Buffer) {
  const scan = await sharp(source)
    .trim()
    .resize(SCAN, SCAN, { fit: "fill" })
    .png({ compressionLevel: 0 })
    .toBuffer();
  const edge = (SCAN - LABEL) / 2;
  return sharp(scan)
    .extract({ left: edge, top: edge, width: LABEL, height: LABEL })
    .webp({ quality: 84, smartSubsample: true })
    .toBuffer();
}

export async function composedDisc(art: Buffer, logo: Buffer, focus?: number) {
  const { lightened } = await readLogo(logo);
  const fitted = await sharp(await lightened())
    .resize(LOGO.width, LOGO.height, { fit: "inside", kernel: "lanczos3" })
    .png({ compressionLevel: 0 })
    .toBuffer();
  const mark = await withShadow(fitted, 12, 0.85);
  const shade = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${LABEL}" height="${LABEL}"><linearGradient id="s" x2="0" y2="1"><stop stop-opacity=".62"/><stop offset=".34" stop-opacity=".34"/><stop offset=".56" stop-opacity="0"/></linearGradient><rect width="100%" height="100%" fill="url(#s)"/></svg>`
  );
  return sharp(await cropAt(art, LABEL, LABEL, focus, SUBJECT))
    .composite([
      { input: shade },
      {
        input: mark.image,
        left: Math.round((LABEL - mark.width) / 2),
        top: Math.round(LOGO.centre - mark.height / 2),
      },
    ])
    .webp({ quality: 84, smartSubsample: true })
    .toBuffer();
}
