import { readFile, rename, writeFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import type { AstroIntegration } from "astro";
import {
  MAX_NOTE,
  NOTE_COLS,
  NOTE_ROWS,
  NOTES_ROUTE,
  noteRows,
} from "../lib/notes";

const MAX_BODY = 16 * 1024;
const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

type Game = Record<string, unknown> & { id: string; note?: string };
type DevServer = Parameters<
  NonNullable<AstroIntegration["hooks"]["astro:server:setup"]>
>[0]["server"];

class Rejection extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

function hostname(value: string | undefined) {
  if (!value) return null;
  try {
    return new URL(value.includes("://") ? value : `http://${value}`);
  } catch {
    return null;
  }
}

function guard(req: IncomingMessage) {
  if (req.method !== "POST") throw new Rejection(405, "method not allowed");
  if (!LOOPBACK_ADDRESSES.has(req.socket.remoteAddress ?? "")) {
    throw new Rejection(403, "notes can only be edited from this machine");
  }
  const host = hostname(req.headers.host);
  const origin = hostname(req.headers.origin);
  if (!host || !LOOPBACK_HOSTS.has(host.hostname)) {
    throw new Rejection(403, "unexpected host");
  }
  if (!origin || origin.host !== host.host) {
    throw new Rejection(403, "cross-origin requests are not allowed");
  }
  if (!req.headers["content-type"]?.startsWith("application/json")) {
    throw new Rejection(415, "expected json");
  }
}

async function readJson(req: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Rejection(413, "request too large");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    throw new Rejection(400, "invalid json");
  }
}

function parse(body: unknown) {
  const { id, note } = (body ?? {}) as { id?: unknown; note?: unknown };
  if (typeof id !== "string" || (note !== null && typeof note !== "string")) {
    throw new Rejection(400, "expected { id: string, note: string | null }");
  }
  const text = (note ?? "").replace(/\r\n?/g, "\n").trim();
  if (text.length > MAX_NOTE || noteRows(text) > NOTE_ROWS) {
    throw new Rejection(
      413,
      `notes must fit ${NOTE_ROWS} rows of ${NOTE_COLS} characters`
    );
  }
  return { id, note: text || undefined };
}

function withNote(game: Game, note: string | undefined) {
  const rest: Game = { ...game };
  delete rest.note;
  if (!note) return rest;
  const entries = Object.entries(rest);
  const after = entries.findIndex(([key]) => key === "blurb");
  entries.splice(after < 0 ? entries.length : after + 1, 0, ["note", note]);
  return Object.fromEntries(entries) as Game;
}

async function save(file: string, id: string, note: string | undefined) {
  const games = JSON.parse(await readFile(file, "utf8")) as Game[];
  const index = games.findIndex((game) => game.id === id);
  if (index < 0) throw new Rejection(404, `no game with id "${id}"`);
  games[index] = withNote(games[index], note);
  const temp = `${file}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(games, null, 2)}\n`);
  await rename(temp, file);
}

const RELOAD_GRACE_MS = 5000;

function skipNextReload(server: DevServer) {
  const hot = server.environments.client.hot;
  const send = hot.send.bind(hot) as (...args: unknown[]) => void;
  let quietUntil = 0;
  hot.send = ((...args: unknown[]) => {
    const [payload] = args as [{ type?: string } | string];
    const reload =
      typeof payload === "object" && payload.type === "full-reload";
    if (reload && Date.now() < quietUntil) {
      quietUntil = 0;
      return;
    }
    send(...args);
  }) as typeof hot.send;
  return () => {
    quietUntil = Date.now() + RELOAD_GRACE_MS;
  };
}

function reply(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(body));
}

export default function noteEditor(): AstroIntegration {
  return {
    name: "note-editor",
    hooks: {
      "astro:server:setup": ({ server, logger }) => {
        const file = join(server.config.root, "src/content/games.json");
        const quiet = skipNextReload(server);
        let queue = Promise.resolve();
        server.middlewares.use(NOTES_ROUTE, (req, res) => {
          queue = queue.then(async () => {
            try {
              guard(req);
              const { id, note } = parse(await readJson(req));
              quiet();
              await save(file, id, note);
              logger.info(`${note ? "saved" : "removed"} note for ${id}`);
              reply(res, 200, { id, note: note ?? null });
            } catch (error) {
              if (error instanceof Rejection) {
                reply(res, error.status, { error: error.message });
                return;
              }
              logger.error(String(error));
              reply(res, 500, { error: "could not save the note" });
            }
          });
        });
      },
    },
  };
}
