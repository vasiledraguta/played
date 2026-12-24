# Local artwork

Every image the site uses is stored in this repo. Builds read local files and
never download artwork.

## Adding or changing a game

1. Edit the game in `src/content/games.json`.
2. Run `bun run art`. It downloads and renders only what changed.
3. Commit the JSON together with `src/assets/art`.

`bun run art tekken-3` renders one game again.

## Fields in `games.json`

| Field   | Meaning                                                          |
| ------- | ---------------------------------------------------------------- |
| `cover` | Cover image                                                      |
| `spine` | A scan or a design, see below                                    |
| `disc`  | `url` of a disc image. `hub` is its clear centre, 0.2 by default |
| `logo`  | Transparent logo. Steam covers find theirs without it            |
| `art`   | Wide key art. Steam covers find theirs without it                |
| `focus` | Where the subject of the key art is, from 0 (left) to 1 (right)  |
| `shots` | Four screenshots for the back cover                              |

A game without `disc` gets one made from its key art and logo.

### Scanned spines

Scans come from any platform. Only the parts worth keeping are used, and the
rest (platform header, product code, ratings) is filled with the background of
the spine. Every number is a share of the height, from 0 (top) to 1 (bottom).

| Field    | Meaning                                                        |
| -------- | -------------------------------------------------------------- |
| `url`    | The scan                                                       |
| `keep`   | Parts to keep: `[from, to]`, or `[from, to, at]` to move one   |
| `mirror` | Fill the ends by mirroring this much of the scan, for textures |
| `fill`   | Fill with this colour instead                                  |
| `logo`   | `[centre, length]` of the game logo, drawn over the scan       |
| `area`   | `[left, width]` of the spine inside a scan of the whole cover  |

### Designed spines

For games without a usable scan.

| Field    | Meaning                                                                                 |
| -------- | --------------------------------------------------------------------------------------- |
| `colour` | Background                                                                              |
| `art`    | `true` shows the key art at the bottom                                                  |
| `hide`   | Parts of the logo to leave out, as `[left, top, right, bottom]`                         |
| `line`   | Parts of a stacked logo to set in one line, same format. A fifth number scales the part |
| `centre` | Where the logo sits, 0.46 by default                                                    |
| `length` | Longest the logo can get, 0.635 by default                                              |
| `width`  | Widest the logo can get, as a share of the spine width                                  |
| `badge`  | Publisher logo for the bottom                                                           |

## Where things live

- `scripts/art.ts` downloads, renders and removes unused files.
- `src/lib/art/pieces.ts` lists the images of a game. Raise a number in
  `VERSIONS` after changing how that image is drawn, to render it again.
- `src/lib/art/spine.ts` and `disc.ts` draw spines and discs.
- `src/assets/art/<id>/` holds the finished WebP files.
- `src/assets/art/lock.json` records which source each file came from.
- `.cache/art` holds the downloaded originals. Git ignores it.

## Notes

- Spines and discs come from the
  [LaunchBox Games Database](https://gamesdb.launchbox-app.com/). Some of the
  discs are fan-made, because the game never came on a PC disc.
- 18 screenshots come from Fandom wikis, which refuse downloads (HTTP 403).
  Their files were recovered from an earlier build. Rendering those games again
  fails until the links are replaced, but the existing files stay in place.
- Cloudflare allows 20,000 static files of 25 MiB each on the free plan, and
  requests for them are free.
- The artwork belongs to its publishers.
