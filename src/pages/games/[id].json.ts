import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";
import { artUrl } from "@/lib/art/urls";

export const getStaticPaths = (async () => {
  const games = await getCollection("games");
  return games.map((game) => ({ params: { id: game.id }, props: { game } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ game: CollectionEntry<"games"> }> = ({
  props,
}) => {
  const { id, data } = props.game;
  const { blurb, developer, publisher, shots } = data;
  return Response.json({
    blurb,
    developer,
    publisher,
    shots: shots.map((_, i) => artUrl(id, `shot-${i + 1}`)),
  });
};
