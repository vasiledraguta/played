import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { INK_NAMES } from "./lib/colour/ink";
import { gamesLoader } from "./lib/gamesLoader";

const games = defineCollection({
  loader: gamesLoader("src/content/games.json"),
  schema: z.object({
    title: z.string(),
    year: z.number().int(),
    cover: z.url(),
    logo: z.url().optional(),
    spine: z.url().optional(),
    disc: z.object({ url: z.url(), hub: z.number() }).optional(),
    art: z.string().optional(),
    logoArt: z.string().optional(),
    blurb: z.string().optional(),
    developer: z.string().optional(),
    publisher: z.string().optional(),
    shots: z.array(z.url()).default([]),
    order: z.number().int(),
    color: z.string(),
    tone: z.string(),
    ink: z.enum(INK_NAMES).optional(),
    discInk: z.string(),
    discLogo: z.string().optional(),
  }),
});

export const collections = { games };
