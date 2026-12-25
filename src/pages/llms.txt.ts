import type { APIRoute } from "astro";
import { sortedGames } from "@/lib/games";
import { AUTHOR, SITE_NAME, SITE_URL, describeShelf } from "@/lib/site";

export const GET: APIRoute = async () => {
  const games = await sortedGames();
  const lines = games.map(({ data }) =>
    [`- ${data.title} (${data.year})`, data.developer]
      .filter(Boolean)
      .join(", ")
  );
  const body = [
    `# ${SITE_NAME}`,
    `> ${describeShelf(games.length)}`,
    `- Site: ${SITE_URL}/\n- Author: [${AUTHOR}](https://draguta.dev)\n- Source: https://github.com/vasiledraguta/played`,
    "## Games",
    lines.join("\n"),
  ].join("\n\n");
  return new Response(`${body}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
