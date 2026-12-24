import sharp from "sharp";

export async function cropAt(
  source: Buffer,
  width: number,
  height: number,
  focus: number | undefined,
  place = 0.5
) {
  if (focus === undefined) {
    return sharp(source)
      .resize(width, height, { position: sharp.strategy.attention })
      .toBuffer();
  }
  const image = await sharp(source).metadata();
  const scale = Math.max(width / image.width, height / image.height);
  const cropWidth = Math.min(image.width, Math.round(width / scale));
  const cropHeight = Math.min(image.height, Math.round(height / scale));
  const left = Math.round(image.width * focus - cropWidth * place);
  return sharp(source)
    .extract({
      left: Math.max(0, Math.min(image.width - cropWidth, left)),
      top: Math.round((image.height - cropHeight) / 2),
      width: cropWidth,
      height: cropHeight,
    })
    .resize(width, height)
    .toBuffer();
}
