import type { APIRoute } from "astro";
import { getGames } from "@/lib/games";
import { buildShelfCss } from "@/components/games/shelf/stylesheet";

export const GET: APIRoute = async () => {
  const games = await getGames();
  return new Response(buildShelfCss(games), {
    headers: { "Content-Type": "text/css; charset=utf-8" },
  });
};
