import "@draguta/game-case/styles.css";
import {
  createCaseViewer,
  loadImage,
  type CaseDock,
  type CaseItem,
  type CaseViewer,
  type CaseViewerHooks,
} from "@draguta/game-case";
import type { ShelfGame } from "@/lib/games";
import { loadBack, subscribeBack } from "./backDetails";
import { VIEWER_GAME_EVENT } from "./events";
import { HAND, loadFonts, MONO, SANS } from "./fonts";
import { SPINE, SPINE_INK, SPINE_LIGHT } from "./spine";

export type ViewerHooks = CaseViewerHooks;

let controller: CaseViewer | null = null;
let subscribed = false;

function toCaseItem(game: ShelfGame): CaseItem {
  return {
    id: game.id,
    title: game.title,
    cover: game.cover,
    meta: game.meta,
    color: game.color,
    developer: game.developer,
    publisher: game.publisher,
    spine: {
      tone: game.tone,
      hasLogo: game.hasLogo,
      fontSize: game.font,
      ink: SPINE_INK.light,
      lighting: SPINE_LIGHT,
      sprite: {
        sheets: game.hasLogo ? [game.sprite, game.logos] : [game.sprite],
        index: game.index,
        width: SPINE.width,
        height: SPINE.height,
        pad: SPINE.pad,
        tracking: SPINE.tracking,
      },
    },
    disc: {
      logo: game.disc || undefined,
      ink: game.ink,
    },
  };
}

export function preloadCase(cover: string, sprites: string[]) {
  void loadImage(cover).catch(() => null);
  for (const sprite of sprites) {
    void loadImage(sprite, { cache: true }).catch(() => null);
  }
  void loadFonts();
}

export function ensureViewer(root: HTMLElement) {
  if (!controller) {
    controller = createCaseViewer(root, {
      fonts: { sans: SANS, mono: MONO, hand: HAND },
      loadDetails: loadBack,
      onActiveChange: (id) => {
        if (!import.meta.env.DEV) return;
        root.dispatchEvent(
          new CustomEvent<string | null>(VIEWER_GAME_EVENT, {
            detail: id,
            bubbles: true,
          })
        );
      },
    });
    if (import.meta.env.DEV && !subscribed) {
      subscribed = true;
      subscribeBack((id, note) => controller?.setNote(id, note));
    }
  }
  return controller;
}

export function openGame(
  root: HTMLElement,
  game: ShelfGame,
  dock: CaseDock,
  hooks?: ViewerHooks
) {
  ensureViewer(root).show(toCaseItem(game), dock, hooks);
}

export function closeViewer() {
  controller?.requestClose();
}
