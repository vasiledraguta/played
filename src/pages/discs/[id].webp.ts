import type { APIRoute, GetStaticPaths } from "astro";
import { getCollection } from "astro:content";

export const getStaticPaths = (async () => {
  const games = await getCollection("games");
  return games
    .filter((game) => game.data.discLogo)
    .map((game) => ({
      params: { id: game.id },
      props: { logo: game.data.discLogo! },
    }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ logo: string }> = ({ props }) =>
  new Response(new Uint8Array(Buffer.from(props.logo, "base64")), {
    headers: { "Content-Type": "image/webp" },
  });
