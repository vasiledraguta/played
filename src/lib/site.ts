export const SITE_NAME = "played";
export const SITE_URL = "https://played.draguta.dev";
export const AUTHOR = "Vasile Draguța";
export const HOME_TITLE = `${SITE_NAME} | ${AUTHOR}'s video game shelf`;

export const TAGLINE = "a shelf of the games i've spent time with.";

export function describeShelf(count: number) {
  return `a shelf of the ${count} video games ${AUTHOR} has spent time with. take a case down, spin it, open it, and pull out the disc.`;
}
