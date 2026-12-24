import sharp from "sharp";
import { composedDisc, scannedDisc } from "./disc";
import {
  designedSpine,
  scannedSpine,
  type SpineDesign,
  type SpineScan,
} from "./spine";

export type ArtSources = {
  id: string;
  cover: string;
  logo?: string;
  art?: string;
  focus?: number;
  spine: SpineScan | SpineDesign;
  disc?: { url: string; hub?: number };
  shots?: string[];
};

export type Piece = {
  name: string;
  version: string;
  sources: string[][];
  render: (...sources: Buffer[]) => Promise<Buffer>;
};

const VERSIONS = { cover: 1, shot: 1, spine: 5, disc: 3 };

const COVER = { width: 720, height: 1008 };
const SHOT = { width: 800, height: 450 };

const STEAM_APP = /\/steam\/apps\/(\d+)\//;

function steamUrls(cover: string, files: string[]) {
  const app = cover.match(STEAM_APP)?.[1];
  if (!app) return [];
  const base = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${app}`;
  return files.map((file) => `${base}/${file}`);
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

function spinePiece(
  spine: ArtSources["spine"],
  art: string[],
  logo: string[],
  focus?: number
): Pick<Piece, "sources" | "render"> {
  if ("url" in spine) {
    return {
      sources: spine.logo ? [[spine.url], logo] : [[spine.url]],
      render: (scan, mark) => scannedSpine(scan, spine, mark),
    };
  }
  return {
    sources: spine.badge ? [art, logo, [spine.badge]] : [art, logo],
    render: (picture, mark, badge) =>
      designedSpine(picture, mark, spine, focus, badge),
  };
}

export function piecesOf(game: ArtSources): Piece[] {
  const { cover, focus, spine, disc, shots = [] } = game;
  const logo = game.logo
    ? [game.logo]
    : steamUrls(cover, ["logo_2x.png", "logo.png"]);
  const art = game.art
    ? [game.art]
    : [...steamUrls(cover, ["library_hero_2x.jpg", "library_hero.jpg"]), cover];
  return [
    {
      name: "cover",
      version: `${VERSIONS.cover}`,
      sources: [[cover]],
      render: renderCover,
    },
    {
      name: "spine",
      version: JSON.stringify([VERSIONS.spine, spine, focus]),
      ...spinePiece(spine, art, logo, focus),
    },
    {
      name: "disc",
      version: [VERSIONS.disc, ...(disc ? [] : [focus])].join(":"),
      sources: disc ? [[disc.url]] : [art, logo],
      render: disc
        ? scannedDisc
        : (picture, mark) => composedDisc(picture, mark, focus),
    },
    ...shots.map((url, i) => ({
      name: `shot-${i + 1}`,
      version: `${VERSIONS.shot}`,
      sources: [[url]],
      render: renderShot,
    })),
  ];
}
