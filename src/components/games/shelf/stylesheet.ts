import { createHash } from "node:crypto";
import type { ShelfGame } from "@/lib/games";
import { SPINE, SPINE_LIGHT } from "../spine";
import { COLUMNS, FRAME, GROWTH, SPINE_HEIGHT, layoutShelf } from "./layout";

export function buildShelfCss(games: ShelfGame[]) {
  const { size, wide, tall } = layoutShelf(games);
  const sprite = games[0]?.sprite;
  const spineLight = `linear-gradient(90deg, ${SPINE_LIGHT.map(([at, color]) => `${color} ${at}%`).join(", ")})`;

  const lengths: [string, number][] = [
    ["--head", FRAME.head],
    ["--lip", FRAME.lip],
    ["--face", FRAME.face],
    ["--side", FRAME.side],
    ["--top", FRAME.top],
    ["--base", FRAME.base],
    ["--inset", FRAME.inset],
    ["--gap", FRAME.gap],
    ["--spine-w", SPINE.width],
    ["--spine-h", SPINE_HEIGHT],
    ["--spine-border", SPINE.border],
  ];
  const vars: [string, string | number][] = [
    ...lengths.map(([name, px]): [string, string] => [name, `${px}px`]),
    ["--sprite", sprite ? `url(${sprite})` : "none"],
    ["--sprite-count", games.length],
    ["--spine-light", spineLight],
    ["--count", size],
  ];

  const varLines = vars.map(([name, value]) => `  ${name}: ${value};`);
  const grownLines = [
    `    --unit: clamp(1px, min(100vw / ${GROWTH.from}, 100vh / ${tall}), ${GROWTH.limit}px);`,
    ...lengths.map(
      ([name, px]) => `    ${name}: round(${px} * var(--unit), 1px);`
    ),
  ];
  const spineRules = games.map(
    (game) =>
      `[data-game-shelf] [data-spine][data-i="${game.index}"] { --i: ${game.index}; --spine: ${game.tone}; }`
  );

  return [
    `[data-game-shelf] {\n${varLines.join("\n")}\n}`,
    `@media (width > ${GROWTH.from}px) {\n  [data-game-shelf] {\n${grownLines.join("\n")}\n  }\n}`,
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
