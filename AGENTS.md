# AGENTS.md – ha-now-playing-card

Media player card for Home Assistant (cover, title, controls, large volume
slider), distributed through HACS as a **Dashboard** (plugin) repository.

## Working agreement

- Work on a feature branch. Commit locally, never push. Push, tags on remotes
  and GitHub releases only on explicit request.
- Commit as the agent with the attribution trailers the session provides.
- Release = two commits: the change, then `vX.Y.Z -- <summary>` that bumps
  `VERSION` in `dist/now-playing-card.js` and moves the CHANGELOG entry from
  *Unreleased* to the new version. Annotated tag `vX.Y.Z` locally.
  The release workflow refuses a tag that does not match `VERSION`.
- Semver: feature = minor, fix = patch.
- TDD: every bug gets a regression test that fails on the old code (check it).
- Never claim "tested in Home Assistant" when only the node tests and the
  mocked preview ran.
- Keep the card small. It is meant to do less than mini-media-player.

## Project structure

```
dist/now-playing-card.js    the card (single file, no build step, no deps)
tests/card.test.mjs         node tests (vm + minimal DOM stub)
docs/preview.html           mocked ha-card + hass, all states, service log
                            (?readme cards only, ?en English, ?dark)
docs/render-previews.sh     renders docs/preview.png (en) and preview-de.png
.github/ISSUE_TEMPLATE/     bug report, feature request
hacs.json                   HACS metadata (filename, min. HA version)
.github/workflows/          validate.yml (HACS, syntax, tests), release.yml
README.md, CHANGELOG.md, LICENSE
```

## Card rules

- Whole file in `(function () { … })();`, syntax ≤ ES2019 (no `?.`, `??`,
  logical assignment, `.at()`, `replaceAll`, `#private`).
- Every `color-mix()` has a plain fallback declaration directly before it;
  no flex/grid `gap`, no `inset`.
- Registration guarded (`customElements.get`, `window.customCards` by type).
- Render errors are caught and shown in the card (`_safeUpdate`).
- Server/user strings only via `textContent`; icons are inline MDI paths.
- Buttons follow `supported_features`; nothing is shown that cannot work.
- Layout: title/artist on top, `.bar` (64 px) at the bottom = `.controls`
  (power, prev, 84 px play, next) + `.volume` (−, slider with `.pct` inside,
  +). Buttons have a `width` and shrink to `min-width` (down to 245 px cards);
  a flex-basis would not count towards the group's width.
  Prev/next only with media and not
  for radio (`isRadio`: `://radio/` URI, type radio/channel, or a station
  of the card playing).
- Volume slider: Pointer Events with touch/mouse fallback, `touch-action:
  pan-y`. Drag only, relative to the current volume: nothing on tap,
  starts after 8 px without a jump, 0–100 % = slider width, at least 200 px.
  Never set the volume from the touched position (taps meant for + hit the
  slider's end). Moves send throttled `volume_set`, release sends the final
  value once. The user's value is kept until HA confirms it or 3 s pass.
- − / +: step on `click` (so a scroll changes nothing), hold via `pointerdown`
  timer, stopped by up/leave/cancel, `_build` and disconnect. No mute button:
  `_sendVolume` unmutes a muted player.
- Cover: `.bg` spans the whole `.frame`, station row included; `<img>` in full height on the right, never `crossOrigin` on the
  visible image. Background colour = main colour via a 32×32 canvas: hue
  groups weighted by saturation, neutral only if no hue has ≥ 4 % of the
  pixels, darkened to lightness ≤ 0.32; tainted canvas -> one CORS probe image -> neutral fallback. Colours
  are cached per URL and applied only if that URL is still the shown cover.
- Stations: only with `stations` set (card is then 4 rows). Favourites via
  `music_assistant.get_library` (radio, favorite, `returnResponse`), config
  entry from `config_entries/get` (no admin needed) or `music_assistant`.
  One request per entry for all cards (10 min). Tap = `volume_set` first, then
  `music_assistant.play_media` with `target`. Active station by
  `media_content_id` = uri, else by name. The editor's `show_stations` switch
  is never written to the config (`formData` / `configFromForm`).
- Two entities, one speaker: `_pair()` = `entity` + partner (`ma_entity`,
  else `findPartner`: other side of the music_assistant platform line via
  `hass.entities`, same device_id, else same name (friendly or device name as
  word sets), else entity ids `x` / `x_…`; each step only if unique).
  `pickActive`: playing > paused, with title +1, tie -> MA. State, controls,
  more-info go to the active one; name from `entity`; stations to the MA one.
- Station row lies on the cover: no strip, divider or background of its own.
- Station logos: `.lbg` (blurred, scaled copy) behind `.lfg` (contain,
  2 px inset). No pixel reading there: TuneIn logos come without CORS.
- Editor: load `ha-form` via `loadCardHelpers()` before use.

## Tests

`node --test tests/*.mjs`. Without Node on this Mac, use VS Code's:
`ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" --test tests/*.mjs`

## GitHub

`main` only takes pull requests (ruleset; required checks "HACS validation"
and "Syntax check and tests"). Release: change and version bump on a branch,
PR, merge, then tag the merged commit on `main` and publish the release.
