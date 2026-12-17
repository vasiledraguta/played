import { createHash } from "node:crypto";
import type { ShelfGame } from "@/lib/games";
import { SPINE, SPINE_INK, SPINE_LIGHT } from "../spine";
import { COLUMNS, FRAME, SPINE_HEIGHT, layoutShelf } from "./layout";

export function buildShelfCss(games: ShelfGame[]) {
  const { size, wide } = layoutShelf(games);
  const sprite = games[0]?.sprite;
  const logos = games[0]?.logos;
  const spineLight = `linear-gradient(90deg, ${SPINE_LIGHT.map(([at, color]) => `${color} ${at}%`).join(", ")})`;

  const vars: [string, string | number][] = [
    ["--head", `${FRAME.head}px`],
    ["--lip", `${FRAME.lip}px`],
    ["--face", `${FRAME.face}px`],
    ["--side", `${FRAME.side}px`],
    ["--top", `${FRAME.top}px`],
    ["--base", `${FRAME.base}px`],
    ["--inset", `${FRAME.inset}px`],
    ["--gap", `${FRAME.gap}px`],
    ["--spine-w", `${SPINE.width}px`],
    ["--spine-h", `${SPINE_HEIGHT}px`],
    ["--spine-border", `${SPINE.border}px`],
    ["--spine-pad", `${SPINE.pad}px`],
    ["--sprite", sprite ? `url(${sprite})` : "none"],
    ["--logos", logos ? `url(${logos})` : "none"],
    ["--sprite-count", games.length],
    ["--spine-tracking", SPINE.tracking],
    ["--spine-light", spineLight],
    ["--ink-light", SPINE_INK.light],
    ["--count", size],
  ];

  const varLines = vars.map(([name, value]) => `  ${name}: ${value};`);
  const spineRules = games.map(
    (game) =>
      `[data-game-shelf] [data-spine][data-i="${game.index}"] { --i: ${game.index}; --spine: ${game.tone}; --spine-font: ${game.font}px; }`
  );

  return [
    `[data-game-shelf] {\n${varLines.join("\n")}\n}`,
    `@media (width >= ${wide}px) {\n  :root .shelf-furniture[data-game-shelf] {\n    grid-template-columns: repeat(${COLUMNS}, max-content);\n    background:\n      var(--frame-light),\n      var(--stiles),\n      var(--stile) center top / 24px 512px repeat-y,\n      var(--boards);\n    background-origin: border-box;\n  }\n}`,
    `@media (width < ${wide}px) {\n  :root .shelf-furniture[data-game-shelf] > .shelf-bay:empty {\n    display: none;\n  }\n}`,
    ...spineRules,
  ].join("\n");
}

export function shelfCssHref(games: ShelfGame[]) {
  const hash = createHash("sha1")
    .update(buildShelfCss(games))
    .digest("hex")
    .slice(0, 10);
  return `/shelf.css?v=${hash}`;
}
