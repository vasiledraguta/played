import { defineCollection } from "astro:content";
import { z } from "astro/zod";
import { gamesLoader } from "./lib/gamesLoader";

const logoParts = z
  .array(
    z.union([
      z.tuple([z.number(), z.number(), z.number(), z.number()]),
      z.tuple([z.number(), z.number(), z.number(), z.number(), z.number()]),
    ])
  )
  .optional();

const games = defineCollection({
  loader: gamesLoader("src/content/games.json"),
  schema: z.object({
    title: z.string(),
    year: z.number().int(),
    cover: z.url(),
    logo: z.url().optional(),
    art: z.url().optional(),
    focus: z.number().min(0).max(1).optional(),
    spine: z.union([
      z.object({
        url: z.url(),
        area: z.tuple([z.number(), z.number()]).optional(),
        keep: z.array(
          z.union([
            z.tuple([z.number(), z.number()]),
            z.tuple([z.number(), z.number(), z.number()]),
          ])
        ),
        mirror: z.number().optional(),
        fill: z
          .string()
          .regex(/^#[0-9a-f]{6}$/)
          .optional(),
        logo: z.tuple([z.number(), z.number()]).optional(),
      }),
      z.object({
        colour: z.string(),
        art: z.boolean().optional(),
        hide: logoParts,
        line: logoParts,
        centre: z.number().optional(),
        length: z.number().optional(),
        width: z.number().optional(),
        badge: z.url().optional(),
      }),
    ]),
    disc: z.object({ url: z.url(), hub: z.number().optional() }).optional(),
    blurb: z.string().optional(),
    developer: z.string().optional(),
    publisher: z.string().optional(),
    shots: z.array(z.url()).default([]),
    order: z.number().int(),
    color: z.string(),
    tone: z.string(),
    spineCell: z.string(),
  }),
});

export const collections = { games };
