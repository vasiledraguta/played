function family(name: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  const stack = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return stack || fallback;
}

export const SANS = family("--font-inter", "Inter, system-ui, sans-serif");
export const MONO = family("--font-jetbrains-mono", "ui-monospace, monospace");
export const HAND = family("--font-hand", "cursive");

let fonts: Promise<unknown> | null = null;
let loaded = false;

export function loadFonts() {
  fonts ??= Promise.all([
    document.fonts.load(`600 13px ${SANS}`),
    document.fonts.load(`500 8px ${MONO}`),
  ])
    .catch(() => null)
    .finally(() => {
      loaded = true;
    });
  return fonts;
}

export function fontsLoaded() {
  return loaded;
}

let hand: Promise<unknown> | null = null;

export function loadHand() {
  hand ??= document.fonts.load(`500 64px ${HAND}`).catch(() => null);
  return hand;
}
