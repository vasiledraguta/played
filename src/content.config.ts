import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { gamesLoader } from "./lib/gamesLoader";

const games = defineCollection({
  loader: gamesLoader("src/content/games.json"),
  schema: z.object({
    title: z.string(),
    year: z.number().int(),
    cover: z.url(),
    fit: z.enum(["cover", "contain"]).optional(),
    blurb: z.string().optional(),
    developer: z.string().optional(),
    publisher: z.string().optional(),
    shots: z.array(z.url()).default([]),
    order: z.number().int(),
    color: z.string(),
    tone: z.string(),
    ink: z.enum(["light", "dark"]),
  }),
});

export const collections = { games };
