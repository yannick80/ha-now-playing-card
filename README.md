<p align="center">
  <a href="https://my.home-assistant.io/redirect/marketplace_repository/?owner=yannick80&repository=ha-now-playing-card&category=plugin">
    <img alt="Open in the Home Assistant Marketplace" src="https://my.home-assistant.io/badges/marketplace_repository.svg"/>
  </a>
</p>
<p align="center">
  <a href="https://github.com/yannick80/ha-now-playing-card/releases/latest">
    <img alt="Latest release" src="https://img.shields.io/github/v/release/yannick80/ha-now-playing-card?label=release"/>
  </a>
  <a href="https://www.home-assistant.io">
    <img alt="HA 2024.12+" src="https://img.shields.io/badge/HA-2024.12%2B-blue.svg"/>
  </a>
  <a href="https://github.com/yannick80/ha-now-playing-card/actions/workflows/validate.yml">
    <img alt="Validate" src="https://img.shields.io/github/actions/workflow/status/yannick80/ha-now-playing-card/validate.yml?branch=main&label=validate"/>
  </a>
  <a href="https://github.com/yannick80/ha-now-playing-card/releases">
    <img alt="Downloads" src="https://img.shields.io/github/downloads/yannick80/ha-now-playing-card/total.svg"/>
  </a>
  <a href="LICENSE">
    <img alt="License" src="https://img.shields.io/github/license/yannick80/ha-now-playing-card.svg"/>
  </a>
</p>

# Now Playing Card

A compact Home Assistant dashboard card for a media player.
It shows what is playing, with the cover on the right in full height and the rest of the card in a matching colour, and has a **large volume slider** that is easy to hit on small displays.

![The card playing with cover, paused and muted, in a phone-sized column, without cover, off, idle and unavailable](docs/preview.png)

<!-- ha-marketplace:exclude-start -->
**Contents:**
[What you get](#what-you-get) ·
[What the card shows](#what-the-card-shows) ·
[Before you start](#before-you-start) ·
[Installation](#installation) ·
[Add the card](#add-the-card) ·
[Options](#options) ·
[Radio stations](#radio-stations) ·
[Tips](#tips) ·
[Troubleshooting & FAQ](#troubleshooting--faq) ·
[Getting help](#getting-help) ·
[For developers](#for-developers) ·
[Credits](#credits)
<!-- ha-marketplace:exclude-end -->

## What you get

- **One card instead of two.** Replaces the built-in `media-control` card plus a `tile` card with the `media-player-volume-slider` feature.
- **Cover as background.** The cover sits on the right in full height, never stretched or cropped; the rest of the card takes the cover's main colour (for a station logo on a white ground: its brand colour), darkened for readable white text, and changes with every track. A soft gradient blends the two. Without a cover the card uses your theme's colours.
- **Large buttons for fingers.** Play/pause is 84 px wide and 64 px high, with − and + for the volume beside it: tap for one step (2 %, adjustable), hold to keep going.
- **Large volume slider** between − and +. Drag it left or right to change the volume from its current value. Tapping it does nothing, so hitting it next to + by accident cannot turn the volume up. Vertical swipes still scroll the page. The slider keeps your value until Home Assistant confirms it, so it does not jump back.
- **Radio stations (optional).** A fourth row with your first four radio favourites from Music Assistant, with logo and name. One tap sets a volume you choose and starts the station, so a speaker left loud after AirPlay does not blast.
- **Only what your player can do.** Buttons the player does not support are left out.
- **Visual editor.** Search for "Now Playing" in the card picker.
- **Fits the sections dashboard.** Full width and three rows high by default. The height stays the same from track to track, so the dashboard does not jump; works in the masonry view too.
- **No other custom cards needed.** One JavaScript file, no dependencies.
- **Written for old wall tablets too:** no JavaScript or CSS newer than their WebViews understand.

## What the card shows

| State | First line | Second line | Controls |
|---|---|---|---|
| Playing / paused | Title (up to two lines) | Artist – Album | previous, play/pause, next, −, volume, + |
| Radio playing | Title (up to two lines) | Station | play/stop, −, volume, + |
| On, nothing playing | Player name | State, e.g. *Idle* | play, −, volume, + |
| Off | Player name | *Off* | power |
| Unavailable | Player name | *Unavailable* | – |

The controls sit in one 64 px high row; in narrow cards the buttons shrink a little. With radio stations the title takes one line. Previous and next are left out for radio streams (a Music Assistant `…://radio/…` URI, content type `radio` or `channel`, or one of the card's stations) and while nothing is playing.

While playing, a thin line along the bottom edge shows the progress. The current volume is shown in percent inside the slider. There is no mute button; if the player is muted elsewhere, the card shows a crossed-out speaker, and changing the volume turns the sound back on.

<details>
<summary>German interface and dark theme (Deutsch)</summary>

![Die Karte auf Deutsch im dunklen Theme](docs/preview-de.png)

</details>

## Before you start

- [ ] **Home Assistant 2024.12 or newer.**
- [ ] **A `media_player` entity**, from any integration (Sonos, Spotify, Music Assistant, Cast, AirPlay, …).
  The card shows what the entity reports. If a cover or the volume is missing on the entity itself, the card cannot show it either.

<!-- ha-marketplace:exclude-start -->
## Installation

### Home Assistant 2026.11 and newer (Marketplace)

**One click:** select this button, then confirm in your Home Assistant.

[![Open Marketplace repository on My Home Assistant](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=yannick80&repository=ha-now-playing-card&category=plugin)

**Or by hand:**

1. In Home Assistant, go to **Settings** > **Marketplace**.
2. In the upper-right corner, select **Add from link**.
3. Under **GitHub link**, enter `https://github.com/yannick80/ha-now-playing-card`. If Home Assistant asks for the type, choose **Dashboard**.
4. Open Now Playing Card and select **Install**.
5. Reload the browser (on phones and tablets: close and reopen the app).

### Home Assistant 2026.10 and older (HACS)

[![Open in HACS on My Home Assistant](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=yannick80&repository=ha-now-playing-card&category=plugin)

1. Open **HACS** in the sidebar.
2. Select the three dots in the upper-right corner, then **Custom repositories**.
3. Enter `https://github.com/yannick80/ha-now-playing-card`, choose the type **Dashboard**, and select **Add**.
4. Open Now Playing Card and select **Download**.
5. Reload the browser.

### Manual installation

1. Download `now-playing-card.js` from the [latest release](https://github.com/yannick80/ha-now-playing-card/releases/latest) (or `dist/now-playing-card.js` from this repository).
2. Copy it to `config/www/now-playing-card.js` (the `www` folder next to `configuration.yaml`; create it if it does not exist).
3. Go to **Settings** > **Dashboards**, select the three dots, then **Resources**.
   (No **Resources** entry? Turn on **Advanced mode** in your user profile first.)
4. Select **Add resource**, enter `/local/now-playing-card.js?v=1.7.0`, choose **JavaScript module** and select **Create**.
   Raise the `?v=` number after each update so browsers load the new file.
5. Reload the browser.
<!-- ha-marketplace:exclude-end -->

## Add the card

1. Open a dashboard, select the pencil, then **Add card**.
2. Search for **Now Playing** and pick **Now Playing Card**.
3. Pick your player under **Media player**. That's it; everything else is optional.

In YAML:

```yaml
type: custom:now-playing-card
entity: media_player.office
```

## Options

| Option | Default | Description |
|---|---|---|
| `entity` | – | The `media_player` entity (required) |
| `name` | the entity's friendly name | Player name, shown while nothing is playing |
| `show_artwork` | `true` | Cover and matching background colour |
| `show_progress` | `true` | Progress line along the bottom edge |
| `volume_step` | `2` | Volume change in % per tap on − or + |
| `stations` | – | `favorites` or a list, see [Radio stations](#radio-stations) |
| `station_volume` | – | Volume in % set when a station is tapped; the editor suggests 20 |
| `music_assistant` | found automatically | Config entry ID of the Music Assistant instance, if you run more than one |
| `ma_entity` | found automatically | The Music Assistant player of the same speaker, see [One speaker, two players](#one-speaker-two-players) |

### Full example

```yaml
type: custom:now-playing-card
entity: media_player.office
name: Office
show_artwork: true
show_progress: false
```

## Radio stations

With [Music Assistant](https://www.home-assistant.io/integrations/music_assistant/), the card can show a row of radio stations below the player. It sits on the same colour as the cover area, a little darker, and makes the card one row taller (four instead of three); the cover area gets a little lower so the station tiles have room for large logos.

![Station row with four radio favourites, the playing one highlighted; a custom list with a name that is not a favourite](docs/preview-stations.png)

In the card editor, switch on **Radio stations (Music Assistant favourites)** and pick the volume. In YAML:

```yaml
type: custom:now-playing-card
entity: media_player.office     # a Music Assistant player
stations: favorites             # the first four radio favourites, by name
station_volume: 20              # volume in % when you tap a station
```

- **Which stations:** your radio favourites in Music Assistant, sorted by name. Mark a station as favourite in Music Assistant (heart) to get it into the row.
- **Tapping a station** first sets the volume to `station_volume`, then starts the station with `music_assistant.play_media` on the card's player. Without `station_volume` the volume stays as it is.
- **The playing station** is highlighted.
- **Stations always play through Music Assistant.** If you picked the speaker's own player (Sonos, Cast, …), the card uses its Music Assistant twin, see below.

### Choosing stations in YAML

Instead of `favorites`, list up to four favourites by name (case does not matter), each optionally with its own volume:

```yaml
stations:
  - hr3 Mittelhessen
  - name: Hit Radio FFH
    volume: 30
  - hr1
station_volume: 20
```

A name that is not a radio favourite is shown greyed out. An entry can also bring its own `media_id` (any Music Assistant URI) and `image`; then it does not have to be a favourite.

## One speaker, two players

With Music Assistant, a Sonos (or Cast, …) speaker appears twice: once from its own integration, which sees AirPlay, Spotify Connect and the Sonos app, and once from Music Assistant, which sees what Music Assistant plays, such as radio. Pick either one; the card finds the other on the same device, by the same name (the device name counts too) or by its entity ID (`media_player.living_room` and `media_player.living_room_living_room`) and treats both as one speaker:

- It shows the one that is playing (Music Assistant if both are) and sends play, stop, skip and volume to that one, so a radio started from the card can be stopped from it, and AirPlay can be paused.
- Radio stations always start on the Music Assistant player.

If the card does not find the twin (different names and devices), set it in the editor under **Music Assistant player** or in YAML:

```yaml
type: custom:now-playing-card
entity: media_player.office          # Sonos
ma_entity: media_player.office_2     # the same speaker in Music Assistant
```

## Tips

- **Tap the title or artist** to open the player's more-info dialog, with source selection, grouping and everything else the card leaves out.
- **Hide the card while the player is off.** In a sections dashboard, open the card's **Visibility** tab and add a condition on the player's state. In other dashboards, wrap the card in a `conditional` card.
- **Volume steps too small or too large?** Set `volume_step`, also in the editor.
- **Keyboard:** the slider takes the arrow keys (5 % steps), Home and End.
- **Volume jumps around while dragging?** Some players need a moment to apply a new volume. The card sends at most about three updates per second while you drag and the final value when you let go.

## Troubleshooting & FAQ

### "Custom element doesn't exist: now-playing-card"

The browser has not loaded the card. Reload the page, and on phones and tablets close and reopen the Home Assistant app.
After a manual install, check the resource under **Settings** > **Dashboards** > **Resources**: `/local/now-playing-card.js` as **JavaScript module**.

### "No media player selected" / "Media player not found"

Pick the player in the card editor. "Media player not found" means the entity ID in the YAML does not exist (any more), for example after the integration was set up again. Pick the player again.

### No cover is shown

The card uses the entity's `entity_picture`. Check the player under **Developer tools** > **States**: if there is no `entity_picture`, the integration does not provide a cover for what is playing. Radio streams often have none.

### The background stays dark grey instead of matching the cover

The card reads the colour from the cover image. Covers served by Home Assistant itself always work. A cover loaded directly from another server (some integrations do that) can only be read if that server allows it (CORS); otherwise the card uses a neutral dark grey. The cover itself is shown either way.

### The station row says "Radio favourites from Music Assistant are not available"

The card could not reach Music Assistant. Check that the integration is set up and loaded, and that it has radio favourites. With more than one Music Assistant instance, pick the right one in the editor (`music_assistant`). The browser console (F12) shows the error.

### No volume slider, or buttons are missing

The card only shows controls the player reports in its `supported_features`. The slider is also hidden while the player is off or does not report a `volume_level`.

### The card still shows the old version after an update

Reload the browser with the cache cleared. The browser console (F12) shows the loaded version as `now-playing-card 1.7.0`.

## Getting help

Open an [issue](https://github.com/yannick80/ha-now-playing-card/issues/new/choose). Please include:

- the card version (shown in the browser console as `now-playing-card x.y.z`),
- your Home Assistant version,
- the media player and its integration,
- your card YAML and, for display problems, a screenshot and the player's attributes from **Developer tools** > **States**.

## For developers

The card is a single plain JavaScript file, `dist/now-playing-card.js`, without build step or dependencies. Edit it, copy it to `config/www/` and reload the browser with the cache disabled.

Tests need only Node.js 22:

```sh
node --test tests/*.mjs
```

`docs/preview.html` shows the real card with a mocked Home Assistant in every state and logs every service call; serve the repository root (`python3 -m http.server`) and open it. The README images are rendered from it: `sh docs/render-previews.sh` (needs Google Chrome).

See [AGENTS.md](AGENTS.md) for the rules the card follows (old WebViews, error handling, slider behaviour) and [CHANGELOG.md](CHANGELOG.md) for what changed.

**Translations** are welcome: add a language to `STRINGS` in `dist/now-playing-card.js` and open a pull request.

**Releasing:** bump `VERSION` in `dist/now-playing-card.js`, move the CHANGELOG entry to the new version, then publish a GitHub release with the tag `vX.Y.Z`. The release workflow checks the version and attaches the file.

## Credits

Inspired by **[mini-media-player](https://github.com/kalkih/mini-media-player)** by [kalkih](https://github.com/kalkih), whose full-cover artwork style this card borrows. If you need more options (grouping, source and sound mode selection, TTS, shortcuts), mini-media-player is the card to use.

The icons are from [Material Design Icons](https://pictogrammers.com/library/mdi/), which ship with Home Assistant.

## License

[MIT](LICENSE)
