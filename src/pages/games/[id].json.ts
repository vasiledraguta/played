import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection, type CollectionEntry } from "astro:content";
import { getImage } from "astro:assets";

export const getStaticPaths = (async () => {
  const games = await getCollection("games");
  return games.map((game) => ({ params: { id: game.id }, props: { game } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ game: CollectionEntry<"games"> }> = async ({
  props,
}) => {
  const { blurb, note, developer, publisher, shots } = props.game.data;
  const images = await Promise.all(
    shots.map((src) =>
      getImage({
        src,
        width: 800,
        height: 450,
        fit: "cover",
        format: "webp",
        quality: 78,
      })
    )
  );
  return Response.json({
    blurb,
    note,
    developer,
    publisher,
    shots: images.map((image) => image.src),
  });
};
