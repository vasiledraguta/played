import sharp from "sharp";

export type ArtSources = {
  id: string;
  cover: string;
  logo?: string;
  spine?: string;
  disc?: { url: string; hub: number };
  shots?: string[];
};

export type Piece = {
  name: string;
  urls: string[];
  optional?: boolean;
  render: (source: Buffer) => Promise<Buffer>;
};

export const RENDER_VERSION = 1;

const COVER = { width: 720, height: 1008 };
const SHOT = { width: 800, height: 450 };
const SPINE = { width: 132, height: 1764 };
const DISC = { scan: 1052, label: 1024 };
const LOGO = 960;

const STEAM_APP = /\/steam\/apps\/(\d+)\//;

function logoUrls(cover: string) {
  const app = cover.match(STEAM_APP)?.[1];
  if (!app) return [];
  const base = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${app}`;
  return [`${base}/logo_2x.png`, `${base}/logo.png`];
}

function renderCover(source: Buffer) {
  return sharp(source)
    .rotate()
    .resize({ ...COVER, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
}

function renderShot(source: Buffer) {
  return sharp(source)
    .rotate()
    .resize({ ...SHOT, fit: "cover", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
}

function renderLogo(source: Buffer) {
  return sharp(source)
    .trim({ threshold: 1 })
    .resize(LOGO, LOGO, {
      fit: "inside",
      withoutEnlargement: true,
      kernel: "lanczos3",
    })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
}

function renderSpine(source: Buffer) {
  return sharp(source)
    .resize({ ...SPINE, fit: "fill" })
    .flatten({ background: "#000" })
    .webp({ quality: 88, smartSubsample: true })
    .toBuffer();
}

async function renderDisc(source: Buffer) {
  const scan = await sharp(source)
    .trim()
    .resize(DISC.scan, DISC.scan, { fit: "fill" })
    .png({ compressionLevel: 0 })
    .toBuffer();
  const edge = (DISC.scan - DISC.label) / 2;
  return sharp(scan)
    .extract({ left: edge, top: edge, width: DISC.label, height: DISC.label })
    .webp({ quality: 84, smartSubsample: true })
    .toBuffer();
}

export function piecesOf(game: ArtSources): Piece[] {
  const { cover, logo, spine, disc, shots = [] } = game;
  const pieces: Piece[] = [
    { name: "cover", urls: [cover], render: renderCover },
    {
      name: "logo",
      urls: logo ? [logo] : logoUrls(cover),
      optional: !logo,
      render: renderLogo,
    },
    { name: "spine", urls: spine ? [spine] : [], render: renderSpine },
    { name: "disc", urls: disc ? [disc.url] : [], render: renderDisc },
    ...shots.map((url, i) => ({
      name: `shot-${i + 1}`,
      urls: [url],
      render: renderShot,
    })),
  ];
  return pieces.filter((piece) => piece.urls.length > 0);
}
