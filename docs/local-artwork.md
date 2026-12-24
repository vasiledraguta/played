# Local artwork

Every image the site uses is stored in this repo. Builds read local files and
never download artwork.

## Adding or changing a game

1. Edit the game in `src/content/games.json`.
2. Run `bun run art`. It downloads and renders only what changed.
3. Commit the JSON together with `src/assets/art`.

`bun run art tekken-3` renders one game again.

## Fields in `games.json`

| Field   | Source                                                            |
| ------- | ----------------------------------------------------------------- |
| `cover` | Cover image                                                       |
| `logo`  | Transparent logo. Steam covers find theirs without it             |
| `spine` | Scan of a real spine. Without it, one is made from cover and logo |
| `disc`  | `url` of a disc scan, and `hub`, the size of its clear centre     |
| `shots` | Four screenshots for the back cover                               |

`hub` is about 0.29 for Xbox discs and 0.2 for the rest.

## Where things live

- `scripts/art.ts` downloads, renders and removes unused files.
- `src/lib/art/pieces.ts` holds sizes and quality. Raise `RENDER_VERSION` after
  changing them to render everything again.
- `src/assets/art/<id>/` holds the finished WebP files.
- `src/assets/art/lock.json` records which source each file came from.
- `.cache/art` holds the downloaded originals. Git ignores it.

## Notes

- Spine and disc scans come from the
  [LaunchBox Games Database](https://gamesdb.launchbox-app.com/).
- 18 screenshots come from Fandom wikis, which refuse downloads (HTTP 403).
  Their files were recovered from an earlier build. Rendering those games again
  fails until the links are replaced, but the existing files stay in place.
- Cloudflare allows 20,000 static files of 25 MiB each on the free plan, and
  requests for them are free.
- The artwork belongs to its publishers.
