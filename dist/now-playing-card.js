/**
 * Now Playing Card – a compact Home Assistant media player card: cover,
 * title, artist, playback controls and a large, touch-friendly volume slider.
 * https://github.com/yannick80/ha-now-playing-card
 *
 * Plain custom element, no build step and no dependencies.
 */

(function () {
"use strict";

const VERSION = "1.7.0";
const TAG = "now-playing-card";

// media_player supported_features bits
const F = {
  PAUSE: 1,
  VOLUME_SET: 4,
  VOLUME_MUTE: 8,
  PREVIOUS_TRACK: 16,
  NEXT_TRACK: 32,
  TURN_ON: 128,
  STOP: 4096,
  PLAY: 16384,
};

// MDI icon paths (inline, so no ha-icon / icon set is needed)
const ICONS = {
  play: "M8,5.14V19.14L19,12.14L8,5.14Z",
  pause: "M14,19H18V5H14M6,19H10V5H6V19Z",
  stop: "M18,18H6V6H18V18Z",
  prev: "M6,18V6H8V18H6M9.5,12L18,6V18L9.5,12Z",
  next: "M16,18H18V6H16M6,18L14.5,12L6,6V18Z",
  minus: "M19,13H5V11H19V13Z",
  plus: "M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z",
  power: "M16.56,5.44L15.11,6.89C16.84,7.94 18,9.83 18,12A6,6 0 0,1 12,18A6,6 0 0,1 6,12C6,9.83 7.16,7.94 8.88,6.88L7.44,5.44C5.36,6.88 4,9.28 4,12A8,8 0 0,0 12,20A8,8 0 0,0 20,12C20,9.28 18.64,6.88 16.56,5.44M13,3H11V13H13",
  music: "M12,3V13.55C11.41,13.21 10.73,13 10,13A4,4 0 0,0 6,17A4,4 0 0,0 10,21A4,4 0 0,0 14,17V7H18V3H12Z",
  volume_off: "M12,4L9.91,6.09L12,8.18M4.27,3L3,4.27L7.73,9H3V15H7L12,20V13.27L16.25,17.53C15.58,18.04 14.83,18.46 14,18.7V20.77C15.38,20.45 16.63,19.82 17.68,18.96L19.73,21L21,19.73L12,10.73M19,12C19,12.94 18.8,13.82 18.46,14.64L19.97,16.15C20.62,14.91 21,13.5 21,12C21,7.72 18,4.14 14,3.23V5.29C16.89,6.15 19,8.83 19,12M16.5,12C16.5,10.23 15.5,8.71 14,7.97V10.18L16.45,12.63C16.5,12.43 16.5,12.21 16.5,12Z",
};

const STRINGS = {
  en: {
    no_entity: "No media player selected",
    not_found: "Media player not found: {entity}",
    play: "Play",
    pause: "Pause",
    stop: "Stop",
    prev: "Previous track",
    next: "Next track",
    power: "Turn on",
    louder: "Louder",
    quieter: "Quieter",
    muted: "muted",
    volume: "Volume",
    stations_loading: "Loading stations …",
    stations_error: "Radio favourites from Music Assistant are not available",
    stations_empty: "No radio favourites in Music Assistant",
    play_station: "Play {name}",
    station_missing: "{name} is not a radio favourite in Music Assistant",
    editor: {
      entity: "Media player",
      name: "Name (optional)",
      show_artwork: "Show cover",
      show_progress: "Show progress",
      volume_step: "Volume step for − and +",
      show_stations: "Radio stations (Music Assistant favourites)",
      station_volume: "Volume when switching station",
      music_assistant: "Music Assistant instance (optional)",
      ma_entity: "Music Assistant player for the same speaker (optional, found automatically)",
    },
  },
  de: {
    no_entity: "Kein Mediaplayer ausgewählt",
    not_found: "Mediaplayer nicht gefunden: {entity}",
    play: "Wiedergabe",
    pause: "Pause",
    stop: "Stopp",
    prev: "Vorheriger Titel",
    next: "Nächster Titel",
    power: "Einschalten",
    louder: "Lauter",
    quieter: "Leiser",
    muted: "stumm",
    volume: "Lautstärke",
    stations_loading: "Sender werden geladen …",
    stations_error: "Radio-Favoriten aus Music Assistant nicht verfügbar",
    stations_empty: "Keine Radio-Favoriten in Music Assistant",
    play_station: "{name} abspielen",
    station_missing: "{name} ist kein Radio-Favorit in Music Assistant",
    editor: {
      entity: "Mediaplayer",
      name: "Name (optional)",
      show_artwork: "Cover anzeigen",
      show_progress: "Fortschritt anzeigen",
      volume_step: "Schrittweite für − und +",
      show_stations: "Radiosender (Music-Assistant-Favoriten)",
      station_volume: "Lautstärke beim Senderwechsel",
      music_assistant: "Music-Assistant-Instanz (optional)",
      ma_entity: "Music-Assistant-Player desselben Lautsprechers (optional, wird automatisch gefunden)",
    },
  },
};

const VOLUME_STEP = 0.05; // keyboard
const DEFAULT_BUTTON_STEP = 2; // % per tap on − / +
const DRAG_THRESHOLD = 8; // px of sideways movement before the slider reacts
const DRAG_MIN_RANGE = 200; // px for 0–100 %, so a short slider is not too jumpy
const HOLD_DELAY = 450; // ms until holding − / + starts repeating
const HOLD_INTERVAL = 200; // ms between repeated steps
const MAX_STATIONS = 4;
const DEFAULT_STATION_VOLUME = 20; // % – set by the editor when stations are switched on
const PENDING_STATION = 8000; // ms a tapped station counts as active before HA reports it

// config entry id ("" = auto) -> { ts, promise } of the radio favourites, shared by all cards
const FAVORITES = {};
const FAVORITES_TTL = 10 * 60 * 1000;

function norm(text) {
  return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
}
const SEND_INTERVAL = 300; // ms between volume_set calls while dragging
const PENDING_TIMEOUT = 3000; // ms to keep the user's value if HA does not confirm it

function strings(hass) {
  const lang = (hass && hass.locale && hass.locale.language) || (hass && hass.language) || "en";
  return lang.toLowerCase().startsWith("de") ? STRINGS.de : STRINGS.en;
}

function fmt(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (values[k] !== undefined && values[k] !== null ? values[k] : ""));
}

function supports(stateObj, feature) {
  return ((stateObj.attributes.supported_features || 0) & feature) === feature;
}

function stateLabel(hass, stateObj) {
  try {
    if (hass.formatEntityState) return hass.formatEntityState(stateObj);
  } catch (e) {
    /* fall through */
  }
  return stateObj.state;
}

// Current position in seconds, extrapolated while playing
function mediaPosition(stateObj, now) {
  const a = stateObj.attributes;
  if (typeof a.media_position !== "number") return null;
  let pos = a.media_position;
  if (stateObj.state === "playing" && a.media_position_updated_at) {
    const t = Date.parse(a.media_position_updated_at);
    if (!isNaN(t)) pos += (now - t) / 1000;
  }
  if (typeof a.media_duration === "number" && a.media_duration > 0) pos = Math.min(pos, a.media_duration);
  return Math.max(0, pos);
}

// A live radio stream: Music Assistant URIs look like provider://radio/id;
// other integrations report the content type. Previous/next make no sense
// there.
function isRadio(attrs) {
  const id = String(attrs.media_content_id || "");
  const type = String(attrs.media_content_type || "").toLowerCase();
  return /:\/\/radio\//i.test(id) || type === "radio" || type === "channel";
}

// The same speaker often exists twice: once from its own integration (Sonos,
// Cast, …), which knows AirPlay and the like, and once from Music Assistant,
// which knows what Music Assistant plays (radio). Its partner is a
// media_player on the other side of that line, on the same device or with the
// same name.
function platformOf(hass, id) {
  const e = hass.entities && hass.entities[id];
  return (e && e.platform) || "";
}

// Names a speaker goes by: its friendly name and its device's name, as sets
// of words, so "Wohnzimmer Wohnzimmer" (device + entity name) = "Wohnzimmer"
function nameKeys(hass, id) {
  const keys = [];
  const add = (text) => {
    const words = norm(text).split(" ").filter(Boolean);
    if (!words.length) return;
    const uniq = words.filter((w, i) => words.indexOf(w) === i).sort().join(" ");
    if (keys.indexOf(uniq) === -1) keys.push(uniq);
  };
  const st = hass.states[id];
  add(st && st.attributes && st.attributes.friendly_name);
  const reg = hass.entities && hass.entities[id];
  const dev = reg && reg.device_id && hass.devices && hass.devices[reg.device_id];
  if (dev) add(dev.name_by_user || dev.name);
  return keys;
}

function objectId(id) {
  return id.slice(id.indexOf(".") + 1);
}

function findPartner(hass, id) {
  if (!hass.states[id]) return null;
  const ma = platformOf(hass, id) === "music_assistant";
  const reg = hass.entities && hass.entities[id];
  const device = reg && reg.device_id;
  const candidates = Object.keys(hass.states).filter((x) => x !== id && x.indexOf("media_player.") === 0 &&
    (platformOf(hass, x) === "music_assistant") !== ma && (platformOf(hass, x) !== "" || ma));
  const only = (list) => (list.length === 1 ? list[0] : null);
  // 1. same device
  const byDevice = only(device ? candidates.filter((x) => hass.entities[x] && hass.entities[x].device_id === device) : []);
  if (byDevice) return byDevice;
  // 2. same name (friendly or device name, word order and repeats ignored)
  const mine = nameKeys(hass, id);
  const byName = only(candidates.filter((x) => nameKeys(hass, x).some((k) => mine.indexOf(k) !== -1)));
  if (byName) return byName;
  // 3. entity ids: media_player.wohnzimmer and media_player.wohnzimmer_wohnzimmer
  const o = objectId(id);
  return only(candidates.filter((x) => {
    const p = objectId(x);
    return p.indexOf(o + "_") === 0 || o.indexOf(p + "_") === 0;
  }));
}

// Which of the two entities shows and gets the controls: the one that plays
// (with a title before one without, Music Assistant on a tie), then the one
// that is paused, else the configured one.
function pickActive(hass, ids, maId) {
  const rank = (id) => {
    const st = hass.states[id];
    if (!st) return -1;
    const a = st.attributes || {};
    let r = 0;
    if (st.state === "playing" || st.state === "buffering") r = 4;
    else if (st.state === "paused") r = 2;
    if (r && a.media_title) r += 1;
    return r;
  };
  let best = ids[0];
  ids.forEach((id) => {
    const r = rank(id);
    const b = rank(best);
    if (r > b || (r === b && r > 0 && id === maId)) best = id;
  });
  return best;
}

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

function svg(path) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"></path></svg>`;
}

// cover URL -> [r, g, b] main colour, shared by all cards
const COLOR_CACHE = {};
const COLOR_CACHE_MAX = 50;

function rememberColor(url, rgb) {
  if (!COLOR_CACHE[url]) {
    const keys = Object.keys(COLOR_CACHE);
    if (keys.length >= COLOR_CACHE_MAX) delete COLOR_CACHE[keys[0]];
  }
  COLOR_CACHE[url] = rgb;
}

// Main colour of the image, or null if it cannot be read (e.g. a cross-origin
// cover without CORS taints the canvas). Coloured pixels are grouped by hue
// (12 sectors) and weighted by saturation, so a station logo on a white
// ground gives its brand colour even when the letters are thin. White, grey
// and black only win when the image has hardly any colour. The result is
// darkened until white text stays readable on it.
const MAIN_COLOR_MAX_LIGHTNESS = 0.32;
const MIN_COLOR_SHARE = 0.04; // share of pixels that must belong to the winning hue
const COLOR_SAMPLE = 32; // px – enough to keep thin letters saturated // coloured weight needed, as share of all pixels

function mainColor(img) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = COLOR_SAMPLE;
    canvas.height = COLOR_SAMPLE;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, COLOR_SAMPLE, COLOR_SAMPLE);
    const d = ctx.getImageData(0, 0, COLOR_SAMPLE, COLOR_SAMPLE).data;
    const groups = {};
    let pixels = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      pixels++;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const light = (max + min) / 510;
      const sat = max ? (max - min) / max : 0;
      let key = "neutral";
      let w = 1;
      if (sat >= 0.2 && light > 0.05 && light < 0.95) {
        let hue;
        if (max === r) hue = ((g - b) / (max - min) + 6) % 6;
        else if (max === g) hue = (b - r) / (max - min) + 2;
        else hue = (r - g) / (max - min) + 4;
        key = String(Math.floor(hue * 2) % 12);
        w = sat;
      }
      const grp = groups[key] || (groups[key] = { r: 0, g: 0, b: 0, w: 0, n: 0 });
      grp.n++;
      grp.r += r * w;
      grp.g += g * w;
      grp.b += b * w;
      grp.w += w;
    }
    let best = null;
    Object.keys(groups).forEach((k) => {
      if (k !== "neutral" && (!best || groups[k].w > best.w)) best = groups[k];
    });
    if (!best || best.n < MIN_COLOR_SHARE * pixels) best = groups.neutral || best;
    if (!best) return null;
    let rgb = [best.r / best.w, best.g / best.w, best.b / best.w];
    const light = (Math.max(rgb[0], rgb[1], rgb[2]) + Math.min(rgb[0], rgb[1], rgb[2])) / 510;
    if (light > MAIN_COLOR_MAX_LIGHTNESS) {
      const f = MAIN_COLOR_MAX_LIGHTNESS / light;
      rgb = rgb.map((v) => v * f);
    }
    return rgb.map((v) => Math.round(v));
  } catch (e) {
    return null;
  }
}

const STYLE = `
  :host {
    display: block;
  }
  ha-card {
    position: relative;
    height: 100%;
    box-sizing: border-box;
    overflow: hidden;
  }
  .bg {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    overflow: hidden;
    /* no transition: .fade's gradient cannot animate, the two must switch together */
    background-color: #333333;
  }
  /* Cover in full height on the right; the rest of the card takes the
     cover's main colour, and .fade blends the two. */
  .cover {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
  }
  .img {
    display: block;
    height: 100%;
    width: auto;
    max-width: none;
  }
  .fade {
    position: absolute;
    top: 0;
    bottom: 0;
    left: -1px;
    width: 60%;
    background-image: linear-gradient(to right, #333333, rgba(51, 51, 51, 0.85) 25%, rgba(51, 51, 51, 0.45) 60%, rgba(51, 51, 51, 0));
  }
  .bg::after {
    content: "";
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    background: linear-gradient(to bottom, rgba(0, 0, 0, 0) 55%, rgba(0, 0, 0, 0.35)),
      linear-gradient(to right, rgba(0, 0, 0, 0.35), rgba(0, 0, 0, 0.22));
  }
  /* .frame = .bg (cover, behind everything) + .top (3 rows, or less with
     stations) + optional .stations row + .progress along the bottom edge */
  .frame {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .top {
    position: relative;
    flex: 1 1 auto;
  }
  .stations {
    position: relative;
    flex: 0 0 auto;
    display: flex;
    align-items: stretch;
    box-sizing: border-box;
    height: 98px;
    padding: 4px 8px 9px;
  }
  /* On a cover: white names, and a dark tile with a thin outline for the
     playing station, visible on light and dark covers alike */
  .frame.art .station,
  .frame.art .stations .hint {
    color: #ffffff;
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8);
  }
  .frame.art .station.active {
    background: rgba(0, 0, 0, 0.38);
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.35);
  }
  .station {
    flex: 1 1 0;
    min-width: 0;
    margin: 0 4px;
    padding: 2px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: var(--secondary-text-color, #727272);
    font: inherit;
    cursor: pointer;
    outline: none;
    -webkit-tap-highlight-color: transparent;
  }
  .station:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .station:focus-visible,
  .frame.art .station:focus-visible {
    box-shadow: 0 0 0 2px var(--primary-color);
  }
  .logo {
    position: relative;
    width: 46px;
    height: 46px;
    border-radius: 10px;
    overflow: hidden;
    background: var(--secondary-background-color, #e5e5e5);
    color: var(--primary-text-color, #212121);
    font-size: 13px;
    font-weight: 700;
    line-height: 46px;
    text-align: center;
    text-transform: uppercase;
  }
  /* Station logo: a blurred, enlarged copy fills the tile in the logo's own
     colours (also behind transparent parts), the logo itself sits on top,
     complete and 2 px from the edge. Works without CORS, unlike reading
     pixels. */
  .logo img {
    position: absolute;
    display: block;
  }
  .logo .lbg {
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    -webkit-transform: scale(1.8);
    transform: scale(1.8);
    -webkit-filter: blur(6px);
    filter: blur(6px);
  }
  .logo .lfg {
    top: 2px;
    left: 2px;
    width: calc(100% - 4px);
    height: calc(100% - 4px);
    object-fit: contain;
    border-radius: 8px;
  }
  .sname {
    max-width: 100%;
    margin-top: 6px;
    font-size: 12px;
    line-height: 16px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .station.active {
    background: rgba(3, 169, 244, 0.15);
    background: color-mix(in srgb, var(--primary-color) 15%, transparent);
    color: var(--primary-color, #03a9f4);
  }
  .station.active .sname {
    font-weight: 500;
  }
  .stations .hint {
    flex: 1 1 auto;
    align-self: center;
    text-align: center;
    font-size: 12px;
    color: var(--secondary-text-color, #727272);
  }
  @media (hover: hover) {
    .station:not(.active):not(:disabled):hover {
      background: rgba(127, 127, 127, 0.15);
    }
    .frame.art .station:not(.active):not(:disabled):hover {
      background: rgba(255, 255, 255, 0.1);
    }
  }
  /* Fixed height of 3 grid rows, so the card does not jump when a title
     changes between one and two lines; the volume row stays at the bottom. */
  .root {
    position: relative;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 182px;
    min-height: calc(3 * var(--row-height, 56px) + 2 * var(--row-gap, 8px) - 2 * var(--ha-card-border-width, 1px));
    padding: 12px;
    color: var(--primary-text-color, #212121);
  }
  .root.art {
    color: #ffffff;
    text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6);
  }
  .head {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
  }
  .info {
    flex: 1 1 auto;
    min-width: 0;
    border-radius: 6px;
    cursor: pointer;
    outline: none;
    -webkit-tap-highlight-color: transparent;
  }
  .info:focus-visible {
    box-shadow: 0 0 0 2px var(--primary-color);
  }
  .title {
    font-size: 16px;
    font-weight: 500;
    line-height: 22px;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    word-break: break-word;
  }
  .artist {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--secondary-text-color, #727272);
  }
  .root.art .artist {
    color: rgba(255, 255, 255, 0.8);
  }
  .artist {
    font-size: 14px;
    line-height: 20px;
  }
  /* Bottom bar, 64 px high for fingers: playback buttons, then one volume
     group of −, slider and +. In narrow cards the buttons shrink. */
  .bar {
    flex: 0 0 auto;
    display: flex;
    align-items: stretch;
    height: 64px;
    margin-top: 6px;
  }
  .controls {
    flex: 0 1 auto;
    min-width: 52px;
    display: flex;
    margin-right: 10px;
  }
  .controls.skip {
    min-width: 112px;
  }
  .btn {
    box-sizing: border-box;
    flex: 0 1 auto;
    width: 44px; /* not as flex-basis: the group would not count it */
    min-width: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 64px;
    padding: 0;
    border: none;
    border-radius: 14px;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    outline: none;
    touch-action: manipulation;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
  }
  .btn svg {
    flex: 0 0 auto;
    width: 28px;
    height: 28px;
    fill: currentColor;
  }
  .root.art .btn:not(.main) svg {
    -webkit-filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.6));
    filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.6));
  }
  .btn:focus-visible {
    box-shadow: 0 0 0 2px var(--primary-color);
  }
  .btn.main {
    width: 84px;
    min-width: 52px;
    border-radius: 16px;
    background: var(--primary-color, #03a9f4);
    color: var(--text-primary-color, #ffffff);
  }
  .btn.main svg {
    width: 40px;
    height: 40px;
  }
  @media (hover: hover) {
    .btn:not(.main):not(.step):hover {
      background: rgba(127, 127, 127, 0.2);
    }
  }
  .volume {
    flex: 1 1 164px;
    min-width: 0;
    display: flex;
  }
  .btn.step {
    width: 52px;
    background: rgba(127, 127, 127, 0.25);
  }
  .root.art .btn.step {
    background: rgba(0, 0, 0, 0.45);
  }
  .btn.step:active {
    background: var(--primary-color, #03a9f4);
    color: var(--text-primary-color, #ffffff);
  }
  .btn.minus {
    border-radius: 16px 0 0 16px;
  }
  .btn.plus {
    border-radius: 0 16px 16px 0;
  }
  .slider {
    position: relative;
    flex: 1 1 56px;
    min-width: 34px;
    height: 64px;
    margin: 0 2px;
    overflow: hidden;
    cursor: ew-resize;
    outline: none;
    touch-action: pan-y;
    -webkit-user-select: none;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    background: rgba(3, 169, 244, 0.2);
    background: color-mix(in srgb, var(--primary-color) 20%, transparent);
  }
  .root.art .slider {
    background: rgba(255, 255, 255, 0.25);
  }
  .slider:focus-visible {
    box-shadow: 0 0 0 2px var(--primary-color);
  }
  .sfill {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    width: 0;
    background: var(--primary-color, #03a9f4);
    transition: width 0.2s ease-out;
  }
  .slider.dragging .sfill {
    transition: none;
  }
  .slider.muted .sfill {
    opacity: 0.45;
  }
  /* Percent in the middle of the slider, below a crossed-out speaker while muted */
  .label {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-size: 15px;
    font-weight: 500;
    white-space: nowrap;
    color: var(--primary-text-color, #212121);
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .root.art .label {
    color: #ffffff;
  }
  .moff {
    width: 18px;
    height: 18px;
    margin-bottom: 2px;
  }
  .moff svg {
    display: block;
    width: 18px;
    height: 18px;
    fill: currentColor;
  }
  .progress {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 3px;
    background: rgba(127, 127, 127, 0.25);
    background: color-mix(in srgb, var(--primary-text-color) 15%, transparent);
  }
  .progress.art {
    background: rgba(255, 255, 255, 0.2);
  }
  .pfill {
    height: 100%;
    width: 0;
    background: var(--primary-color, #03a9f4);
  }
  /* With stations: 148 + 98 px = 4 grid rows (248 px) minus the card's
     border. That leaves one line for the title. */
  .frame.has-stations .root {
    min-height: 148px;
  }
  .frame.has-stations .head {
    align-items: flex-start;
  }
  .frame.has-stations .title {
    -webkit-line-clamp: 1;
    word-break: break-all;
  }
  [hidden] {
    display: none !important;
  }
`;

const TEMPLATE = `
<ha-card>
<div class="frame">
<div class="bg" hidden><div class="cover"><img class="img" alt=""><div class="fade"></div></div></div>
<div class="top">
  <div class="root">
    <div class="head">
      <div class="info" role="button" tabindex="0">
        <div class="title"></div>
        <div class="artist"></div>
      </div>
    </div>
    <div class="bar">
      <div class="controls">
        <button class="btn power" type="button">${svg(ICONS.power)}</button>
        <button class="btn prev" type="button">${svg(ICONS.prev)}</button>
        <button class="btn main play" type="button"></button>
        <button class="btn next" type="button">${svg(ICONS.next)}</button>
      </div>
      <div class="volume">
        <button class="btn step minus" type="button">${svg(ICONS.minus)}</button>
        <div class="slider" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100"><div class="sfill"></div><div class="label"><div class="moff" hidden>${svg(ICONS.volume_off)}</div><div class="pct"></div></div></div>
        <button class="btn step plus" type="button">${svg(ICONS.plus)}</button>
      </div>
    </div>
  </div>
</div>
<div class="stations" hidden></div>
<div class="progress"><div class="pfill"></div></div>
</div>
</ha-card>`;

const PARTS = ["bg", "img", "fade", "root", "info", "title", "artist", "controls", "power", "prev", "play", "next",
  "volume", "minus", "plus", "slider", "sfill", "moff", "pct", "progress", "pfill", "stations", "frame", "bar"];

class NowPlayingCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement(`${TAG}-editor`);
  }

  static getStubConfig(hass) {
    try {
      const states = (hass && hass.states) || {};
      const ids = Object.keys(states).filter((id) => id.indexOf("media_player.") === 0);
      const playing = ids.find((id) => states[id].state === "playing");
      return { entity: playing || ids[0] || "" };
    } catch (e) {
      console.error(`${TAG}: getStubConfig failed`, e);
      return { entity: "" };
    }
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._pending = null; // { v, ts } – volume the user set, until HA confirms it
    this._dragging = false;
    this._lastSend = 0;
    this._holdTimer = null;
    this._stopHold = () => {};
  }

  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    if (config.entity && String(config.entity).indexOf("media_player.") !== 0) {
      throw new Error("'entity' must be a media_player entity");
    }
    if (config.ma_entity && String(config.ma_entity).indexOf("media_player.") !== 0) {
      throw new Error("'ma_entity' must be a media_player entity");
    }
    if (config.stations && config.stations !== "favorites" && config.stations !== true && !Array.isArray(config.stations)) {
      throw new Error("'stations' must be a list or 'favorites'");
    }
    this._config = { ...config };
    this._pending = null;
    this._favState = null;
    this._stationSig = null;
    this._build();
    if (this._hass) this._safeUpdate();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._config) this._safeUpdate();
  }

  get hass() {
    return this._hass;
  }

  connectedCallback() {
    clearInterval(this._timer);
    this._timer = setInterval(() => this._tick(), 1000);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    this._timer = null;
    this._stopHold();
  }

  getCardSize() {
    return 4;
  }

  getGridOptions() {
    // Fixed 3 rows: the content (two-line title + volume row) fits, and the
    // height does not change with the track
    // One more row for the station strip
    const rows = this._config && this._config.stations ? 4 : 3;
    return { columns: 12, min_columns: 6, rows: rows, min_rows: rows };
  }

  _safeUpdate() {
    try {
      this._update();
    } catch (e) {
      console.error(`${TAG}: render failed`, e);
      this._showWarning(`${TAG}: ${(e && e.message) || e}`);
    }
  }

  // ------------------------------------------------------------------ build

  _build() {
    this._stopHold();
    this._stopHold = () => {};
    this._warning = false;
    this.shadowRoot.innerHTML = `<style>${STYLE}</style>${TEMPLATE}`;
    const els = { card: this.shadowRoot.querySelector("ha-card") };
    PARTS.forEach((p) => {
      els[p] = this.shadowRoot.querySelector(`.${p}`);
    });
    this._els = els;

    els.info.addEventListener("click", () => this._moreInfo());
    els.info.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        this._moreInfo();
      }
    });
    els.img.addEventListener("error", () => {
      this._imgFailed = els.img.getAttribute("src");
      this._safeUpdate();
    });
    els.img.addEventListener("load", () => this._pickColor(els.img.getAttribute("src")));
    els.power.addEventListener("click", () => this._call("turn_on"));
    els.prev.addEventListener("click", () => this._call("media_previous_track"));
    els.next.addEventListener("click", () => this._call("media_next_track"));
    els.play.addEventListener("click", () => {
      const service = { play: "media_play", pause: "media_pause", stop: "media_stop" }[this._playAction];
      if (service) this._call(service);
    });
    this._wireStep(els.minus, -1);
    this._wireStep(els.plus, 1);
    this._wireSlider(els.slider);
  }

  // − / +: a tap is one step, holding repeats. The step itself runs on
  // `click`, so a page scroll that starts on the button changes nothing.
  _wireStep(el, dir) {
    let held = false;
    const stop = () => {
      if (this._holdTimer) clearTimeout(this._holdTimer);
      this._holdTimer = null;
      if (held) this._sendVolume(); // the last steps may not have been sent yet
    };
    const repeat = () => {
      held = true;
      this._holdTimer = this._step(dir, true) ? setTimeout(repeat, HOLD_INTERVAL) : null;
    };
    el.addEventListener("pointerdown", (ev) => {
      if (ev.button > 0) return;
      this._stopHold();
      held = false;
      this._stopHold = stop;
      this._holdTimer = setTimeout(repeat, HOLD_DELAY);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach((type) => el.addEventListener(type, () => {
      stop();
      if (type === "pointercancel") held = false;
    }));
    el.addEventListener("contextmenu", (ev) => ev.preventDefault()); // long press on touch screens
    el.addEventListener("click", () => {
      if (!held) this._step(dir, false);
      held = false;
    });
  }

  // One step; false when there is nothing (more) to change
  _step(dir, live) {
    if (this._volDisabled || !this._els || this._els.volume.hidden) return false;
    const n = Number(this._config.volume_step);
    const step = n > 0 ? Math.min(n, 50) : DEFAULT_BUTTON_STEP;
    const cur = this._pending ? this._pending.v : this._volume;
    const v = Math.round(clamp01(cur + (dir * step) / 100) * 100) / 100;
    if (v === Math.round(cur * 100) / 100) return false;
    this._setVolume(v, live);
    return true;
  }

  _setVolume(v, live) {
    this._pending = { v, ts: Date.now() };
    this._showVolume(v);
    if (!live || Date.now() - this._lastSend >= SEND_INTERVAL) this._sendVolume();
  }

  // The slider only reacts to dragging, relative to the current volume. A tap
  // does nothing: tapping + quickly often hits the slider's end next to it.
  _wireSlider(el) {
    let from = null; // { x, v } where the finger went down / the drag began
    const start = (x) => {
      from = null;
      if (this._volDisabled) return false;
      from = { x, v: this._pending ? this._pending.v : this._volume };
      return true;
    };
    const move = (x, live) => {
      if (!from) return;
      if (!this._dragging) {
        const dx = x - from.x;
        if (Math.abs(dx) < DRAG_THRESHOLD) return;
        from.x += dx > 0 ? DRAG_THRESHOLD : -DRAG_THRESHOLD; // begin without a jump
        this._dragging = true;
        el.classList.add("dragging");
      }
      const rect = el.getBoundingClientRect();
      const range = Math.max((rect && rect.width) || 0, DRAG_MIN_RANGE);
      this._dragTo(from.v + (x - from.x) / range, live);
    };
    const end = (commit) => {
      from = null;
      if (!this._dragging) return;
      this._dragging = false;
      el.classList.remove("dragging");
      if (commit) {
        this._sendVolume();
      } else {
        this._pending = null;
        this._safeUpdate();
      }
    };

    if (window.PointerEvent) {
      el.addEventListener("pointerdown", (ev) => {
        if (ev.button > 0) return;
        if (start(ev.clientX)) {
          try {
            el.setPointerCapture(ev.pointerId);
          } catch (e) {
            /* ignore */
          }
        }
      });
      el.addEventListener("pointermove", (ev) => move(ev.clientX, true));
      el.addEventListener("pointerup", (ev) => {
        move(ev.clientX, false);
        end(true);
      });
      el.addEventListener("pointercancel", () => end(false));
    } else {
      // Old WebViews without Pointer Events
      el.addEventListener("touchstart", (ev) => start(ev.touches[0].clientX), { passive: true });
      el.addEventListener("touchmove", (ev) => move(ev.touches[0].clientX, true), { passive: true });
      el.addEventListener("touchend", () => end(true));
      el.addEventListener("touchcancel", () => end(false));
      el.addEventListener("mousedown", (ev) => {
        if (!start(ev.clientX)) return;
        const mm = (e2) => move(e2.clientX, true);
        const mu = () => {
          window.removeEventListener("mousemove", mm);
          window.removeEventListener("mouseup", mu);
          end(true);
        };
        window.addEventListener("mousemove", mm);
        window.addEventListener("mouseup", mu);
      });
    }

    el.addEventListener("keydown", (ev) => {
      if (this._volDisabled) return;
      const cur = this._pending ? this._pending.v : this._volume;
      let v = null;
      if (ev.key === "ArrowRight" || ev.key === "ArrowUp") v = cur + VOLUME_STEP;
      else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") v = cur - VOLUME_STEP;
      else if (ev.key === "Home") v = 0;
      else if (ev.key === "End") v = 1;
      if (v === null) return;
      ev.preventDefault();
      this._setVolume(Math.round(clamp01(v) * 100) / 100, false);
    });
  }

  _dragTo(v, live) {
    this._pending = { v: Math.round(clamp01(v) * 100) / 100, ts: Date.now() };
    this._showVolume(this._pending.v);
    if (live && Date.now() - this._lastSend >= SEND_INTERVAL) this._sendVolume();
  }

  _sendVolume() {
    if (!this._pending) return;
    const now = Date.now();
    this._pending.ts = now;
    if (this._pending.v === this._lastSentV && now - this._lastSend < PENDING_TIMEOUT) return;
    this._lastSend = now;
    this._lastSentV = this._pending.v;
    // There is no mute button: changing the volume turns the sound back on
    const st = this._stateObj();
    if (st && st.attributes.is_volume_muted && supports(st, F.VOLUME_MUTE) && now - (this._lastUnmute || 0) > PENDING_TIMEOUT) {
      this._lastUnmute = now;
      this._call("volume_mute", { is_volume_muted: false });
    }
    this._call("volume_set", { volume_level: this._pending.v });
  }

  _call(service, data) {
    if (!this._hass || !this._config || !this._config.entity) return;
    const p = this._hass.callService("media_player", service, { entity_id: this._activeId(), ...(data || {}) });
    if (p && p.catch) p.catch((e) => console.error(`${TAG}: ${service} failed`, e));
  }

  _moreInfo() {
    if (!this._config || !this._config.entity) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", {
      detail: { entityId: this._activeId() }, bubbles: true, composed: true,
    }));
  }

  _stateObj() {
    return this._hass && this._config && this._config.entity ? this._hass.states[this._activeId()] : undefined;
  }

  // The configured entity and, if there is one, its Music Assistant / own-
  // integration partner (`ma_entity`, else found by device or name)
  _pair() {
    const hass = this._hass;
    const c = this._config;
    const key = c.entity + "|" + (c.ma_entity || "");
    if (this._pairKey !== key || !this._pairIds) {
      let partner = c.ma_entity && c.ma_entity !== c.entity ? c.ma_entity : null;
      if (!partner && c.ma_entity !== c.entity) {
        try {
          partner = findPartner(hass, c.entity);
        } catch (e) {
          partner = null;
        }
      }
      // retry the lookup while the entity is still missing
      if (hass.states[c.entity]) this._pairKey = key;
      this._pairIds = partner ? [c.entity, partner] : [c.entity];
      const isMa = (id) => id === c.ma_entity || platformOf(hass, id) === "music_assistant";
      this._maId = c.ma_entity || this._pairIds.filter(isMa)[0] || c.entity;
    }
    return this._pairIds;
  }

  _activeId() {
    const ids = this._pair().filter((id) => this._hass.states[id]);
    return ids.length ? pickActive(this._hass, ids, this._maId) : this._config.entity;
  }

  // ----------------------------------------------------------------- update

  _update() {
    if (this._warning) this._build();
    const hass = this._hass;
    const c = this._config;
    const t = strings(hass);
    if (!c.entity) {
      this._showWarning(t.no_entity);
      return;
    }
    this._pair();
    const st = hass.states[c.entity] ? hass.states[this._activeId()] : undefined;
    if (!st) {
      this._showWarning(fmt(t.not_found, { entity: c.entity }));
      return;
    }

    const e = this._els;
    const a = st.attributes || {};
    const state = st.state;
    this._renderStations(t);
    const unavailable = state === "unavailable" || state === "unknown";
    const off = unavailable || state === "off";
    const own = hass.states[c.entity].attributes || {};
    const name = c.name || own.friendly_name || a.friendly_name || c.entity;
    const hasMedia = !off && !!a.media_title;

    // Text
    e.title.textContent = hasMedia ? a.media_title : name;
    e.artist.textContent = hasMedia
      ? [a.media_artist || a.media_series_title, a.media_album_name].filter(Boolean).join(" – ")
      : stateLabel(hass, st);
    e.artist.hidden = !e.artist.textContent;

    // Cover as full-card background
    const pic = off || c.show_artwork === false ? "" : a.entity_picture_local || a.entity_picture || "";
    const url = pic && hass.hassUrl ? hass.hassUrl(pic) : pic;
    const art = !!url && url !== this._imgFailed;
    if (art && e.img.getAttribute("src") !== url) {
      e.img.setAttribute("src", url);
      // Known colour right away; otherwise the old one stays until the new cover has loaded
      if (COLOR_CACHE[url]) this._applyColor(url, COLOR_CACHE[url]);
    }
    e.bg.hidden = !art;
    e.frame.classList.toggle("art", art);
    e.root.classList.toggle("art", art);
    e.progress.classList.toggle("art", art);

    // Progress: thin line along the bottom edge
    const showProgress = c.show_progress !== false && hasMedia &&
      typeof a.media_duration === "number" && a.media_duration > 0 && typeof a.media_position === "number";
    e.progress.hidden = !showProgress;
    if (showProgress) this._renderProgress(st);

    // Controls
    const radio = hasMedia && (isRadio(a) || this._playingStation(st));
    let action = null;
    if (!off) {
      if (state === "playing" || state === "buffering") {
        // a live stream is stopped, not paused (a paused stream would lag behind)
        if (radio && supports(st, F.STOP)) action = "stop";
        else if (supports(st, F.PAUSE)) action = "pause";
        else if (supports(st, F.STOP)) action = "stop";
      } else if (supports(st, F.PLAY)) {
        action = "play";
      }
    }
    this._playAction = action;
    e.play.hidden = !action;
    if (action) {
      this._icon(e.play, action);
      e.play.setAttribute("aria-label", t[action]);
    }
    e.power.hidden = !(state === "off" && supports(st, F.TURN_ON));
    // Skipping needs something to skip: not while idle, not on a radio stream
    const skip = hasMedia && !radio;
    e.prev.hidden = !skip || !supports(st, F.PREVIOUS_TRACK);
    e.next.hidden = !skip || !supports(st, F.NEXT_TRACK);
    e.controls.classList.toggle("skip", !e.prev.hidden || !e.next.hidden);
    e.power.setAttribute("aria-label", t.power);
    e.prev.setAttribute("aria-label", t.prev);
    e.next.setAttribute("aria-label", t.next);
    e.controls.hidden = e.power.hidden && e.prev.hidden && e.play.hidden && e.next.hidden;

    // Volume (hidden while off or unknown – a dead slider is just noise)
    e.volume.hidden = off || !supports(st, F.VOLUME_SET) || typeof a.volume_level !== "number";
    if (!e.volume.hidden) this._renderVolume(st, off, t);
    e.bar.hidden = e.controls.hidden && e.volume.hidden;
  }

  // ---------------------------------------------------------------- stations

  // Entries from the config (max. 4). A string is the name of a Music
  // Assistant radio favourite; an object can give name, media_id, image and
  // volume directly. `stations: favorites` = the first four favourites.
  _stationEntries() {
    const c = this._config.stations;
    if (c === "favorites" || c === true) return null;
    return c.slice(0, MAX_STATIONS).map((x) => (typeof x === "string" ? { name: x } : { ...x }));
  }

  _maEntity() {
    this._pair();
    return this._maId;
  }

  _loadFavorites() {
    if (this._favState) return;
    this._favState = "loading";
    const hass = this._hass;
    const configured = this._config.music_assistant || "";
    const cached = FAVORITES[configured];
    if (!cached || Date.now() - cached.ts > FAVORITES_TTL) {
      FAVORITES[configured] = { ts: Date.now(), promise: this._fetchFavorites(hass, configured) };
    }
    FAVORITES[configured].promise
      .then((list) => {
        this._favorites = list;
        this._favState = "done";
        this._safeUpdate();
      })
      .catch((err) => {
        delete FAVORITES[configured]; // try again on the next card update after a config change
        console.error(`${TAG}: loading radio favourites failed`, err);
        this._favState = "error";
        this._safeUpdate();
      });
  }

  _fetchFavorites(hass, configured) {
    const entry = configured ? Promise.resolve(configured)
      : hass.callWS({ type: "config_entries/get", domain: "music_assistant" }).then((list) => {
        const all = list || [];
        const e = all.find((x) => x.state === "loaded") || all[0];
        if (!e) throw new Error("no Music Assistant config entry");
        return e.entry_id;
      });
    return entry
      .then((id) => hass.callService("music_assistant", "get_library",
        { config_entry_id: id, media_type: "radio", favorite: true, limit: 50, order_by: "name" },
        undefined, false, true))
      .then((res) => ((res && res.response && res.response.items) || [])
        .map((i) => ({ name: i.name, media_id: i.uri, image: i.image })));
  }

  // undefined while the favourites are loading or failed
  _stations() {
    const entries = this._stationEntries();
    if (entries && entries.every((x) => x.media_id)) return entries;
    this._loadFavorites();
    if (this._favState !== "done") return undefined;
    const fav = this._favorites;
    if (!entries) return fav.slice(0, MAX_STATIONS);
    return entries.map((x) => {
      if (x.media_id) return x;
      const f = fav.find((y) => norm(y.name) === norm(x.name));
      return f ? { ...f, ...x, media_id: f.media_id, image: x.image || f.image } : { ...x, missing: true };
    });
  }

  _renderStations(t) {
    const el = this._els.stations;
    el.hidden = !this._config.stations;
    this._els.frame.classList.toggle("has-stations", !el.hidden);
    this._stationList = null;
    if (el.hidden) return;
    const list = this._stations();
    this._stationList = list || null;
    let hint = null;
    if (list === undefined) hint = this._favState === "error" ? t.stations_error : t.stations_loading;
    else if (!list.length) hint = t.stations_empty;
    const sig = hint || JSON.stringify(list.map((x) => [x.name, x.media_id, x.image, !!x.missing]));
    if (sig !== this._stationSig) {
      this._stationSig = sig;
      el.innerHTML = "";
      this._stationButtons = [];
      if (hint) {
        const h = document.createElement("div");
        h.className = "hint";
        h.textContent = hint;
        el.appendChild(h);
      } else {
        list.forEach((x) => el.appendChild(this._stationButton(x, t)));
      }
    }
    const active = this._activeStation(list);
    this._stationButtons.forEach((b) => b.classList.toggle("active", !!active && b._station.media_id === active));
  }

  _stationButton(x, t) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "station";
    b._station = x;
    b.disabled = !!x.missing;
    b.title = fmt(x.missing ? t.station_missing : t.play_station, { name: x.name });
    b.setAttribute("aria-label", b.title);
    const logo = document.createElement("div");
    logo.className = "logo";
    logo.textContent = String(x.name || "?").replace(/\s+/g, "").slice(0, 3);
    if (x.image) {
      const src = this._hass.hassUrl ? this._hass.hassUrl(x.image) : x.image;
      const back = document.createElement("img");
      back.className = "lbg";
      back.alt = "";
      back.setAttribute("aria-hidden", "true");
      const front = document.createElement("img");
      front.className = "lfg";
      front.alt = "";
      // a broken logo leaves the initials, not an empty blur
      const drop = () => [back, front].forEach((i) => i.parentNode && i.parentNode.removeChild(i));
      front.addEventListener("error", drop);
      back.setAttribute("src", src);
      front.setAttribute("src", src);
      logo.appendChild(back);
      logo.appendChild(front);
    }
    const name = document.createElement("div");
    name.className = "sname";
    name.textContent = x.name || "";
    b.appendChild(logo);
    b.appendChild(name);
    b.addEventListener("click", () => this._playStation(x));
    this._stationButtons.push(b);
    return b;
  }

  // media_id of the station that is playing, or of the one just tapped
  _activeStation(list) {
    if (!list || !list.length) return null;
    if (this._pendingStation && Date.now() - this._pendingStation.ts < PENDING_STATION) return this._pendingStation.id;
    // The Music Assistant player keeps its radio (paused) while the speaker
    // plays something else, e.g. AirPlay on the Sonos twin: no highlight then
    const ma = this._maEntity();
    if (this._activeId() !== ma) return null;
    const hit = this._matchStation(list, this._hass.states[ma]);
    return hit ? hit.media_id : null;
  }

  // The station of the list that the player reports, by uri or by name
  _matchStation(list, st) {
    if (!list || !list.length || !st || ["off", "unavailable", "unknown"].indexOf(st.state) !== -1) return null;
    const a = st.attributes || {};
    const names = [a.media_channel, a.media_album_name, a.media_artist, a.media_title].filter(Boolean).map(norm);
    return list.find((x) => !x.missing && (x.media_id === a.media_content_id || names.indexOf(norm(x.name)) !== -1)) || null;
  }

  // Is one of the card's stations playing on the card's player?
  _playingStation(st) {
    return !!this._matchStation(this._stationList, st);
  }

  // Volume first (speakers are often left loud after AirPlay), then play
  _playStation(x) {
    if (x.missing || !this._hass) return;
    const target = this._maEntity();
    const vol = typeof x.volume === "number" ? x.volume : this._config.station_volume;
    this._pendingStation = { id: x.media_id, ts: Date.now() };
    this._safeUpdate();
    const hass = this._hass;
    const play = () => hass.callService("music_assistant", "play_media",
      { media_id: x.media_id, media_type: "radio" }, { entity_id: target });
    const p = typeof vol === "number"
      ? Promise.resolve(hass.callService("media_player", "volume_set",
        { entity_id: target, volume_level: clamp01(vol / 100) })).then(play)
      : play();
    if (p && p.catch) p.catch((err) => console.error(`${TAG}: playing ${x.name} failed`, err));
  }

  _renderProgress(st) {
    const e = this._els;
    const dur = st.attributes.media_duration;
    const pos = mediaPosition(st, Date.now()) || 0;
    e.pfill.style.width = `${Math.round((pos / dur) * 1000) / 10}%`;
  }

  _renderVolume(st, off, t) {
    const e = this._els;
    const a = st.attributes;
    const known = typeof a.volume_level === "number";
    this._volume = known ? a.volume_level : 0;
    this._volDisabled = off || !known;

    if (this._pending && !this._dragging) {
      const confirmed = known && Math.abs(a.volume_level - this._pending.v) < 0.011;
      if (confirmed || Date.now() - this._pending.ts > PENDING_TIMEOUT) this._pending = null;
    }
    this._showVolume(this._pending ? this._pending.v : this._volume);

    const muted = !!a.is_volume_muted;
    e.slider.classList.toggle("muted", muted);
    e.slider.setAttribute("aria-disabled", String(this._volDisabled));
    e.slider.setAttribute("aria-label", muted ? `${t.volume} (${t.muted})` : t.volume);
    e.moff.hidden = !muted;
    e.minus.setAttribute("aria-label", t.quieter);
    e.plus.setAttribute("aria-label", t.louder);
  }

  _showVolume(v) {
    const pct = Math.round(v * 100);
    this._els.sfill.style.width = `${pct}%`;
    this._els.pct.textContent = `${pct} %`;
    this._els.slider.setAttribute("aria-valuenow", String(pct));
  }

  // Background colour = the cover's main colour, once the cover has loaded
  _pickColor(url) {
    if (!url || !this._els) return;
    const rgb = COLOR_CACHE[url] || mainColor(this._els.img);
    if (rgb) {
      rememberColor(url, rgb);
      this._applyColor(url, rgb);
      return;
    }
    // Cross-origin cover: read a CORS copy; works only if its server allows it
    const probe = document.createElement("img");
    probe.crossOrigin = "anonymous";
    probe.addEventListener("load", () => {
      const c = mainColor(probe);
      if (c) rememberColor(url, c);
      this._applyColor(url, c);
    });
    probe.addEventListener("error", () => this._applyColor(url, null));
    probe.setAttribute("src", url);
  }

  // rgb null = neutral fallback from the CSS
  _applyColor(url, rgb) {
    const e = this._els;
    if (!e || e.img.getAttribute("src") !== url) return; // cover changed meanwhile
    if (!rgb) {
      e.bg.style.backgroundColor = "";
      e.fade.style.backgroundImage = "";
      return;
    }
    const c = rgb.join(", ");
    e.bg.style.backgroundColor = `rgb(${c})`;
    e.fade.style.backgroundImage =
      `linear-gradient(to right, rgb(${c}), rgba(${c}, 0.85) 25%, rgba(${c}, 0.45) 60%, rgba(${c}, 0))`;
  }

  _icon(el, name) {
    if (el._icon === name) return;
    el.innerHTML = svg(ICONS[name]);
    el._icon = name;
  }

  _tick() {
    if (!this._hass || !this._config || !this._els || this._warning) return;
    const st = this._stateObj();
    if (!st) return;
    if (!this._els.progress.hidden && st.state === "playing") this._renderProgress(st);
    if (this._pending && !this._dragging && Date.now() - this._pending.ts > PENDING_TIMEOUT) this._safeUpdate();
  }

  _showWarning(text) {
    this._warning = true;
    this.shadowRoot.innerHTML = `<ha-card><div class="warning"></div></ha-card>
      <style>.warning{padding:12px 16px;color:var(--error-color,#db4437);}</style>`;
    this.shadowRoot.querySelector(".warning").textContent = text;
    this._els = null;
  }
}

// -------------------------------------------------------------------- editor

// The editor shows a switch `show_stations`; the config keeps `stations`
// (`favorites`, or a list written in YAML, which the switch leaves alone).
function formData(config) {
  return { show_artwork: true, show_progress: true, volume_step: DEFAULT_BUTTON_STEP, ...config, show_stations: !!config.stations };
}

function configFromForm(value, previous) {
  const config = { ...value };
  const show = config.show_stations;
  delete config.show_stations;
  if (show) {
    config.stations = previous.stations || "favorites";
    if (typeof config.station_volume !== "number") config.station_volume = DEFAULT_STATION_VOLUME;
  } else {
    delete config.stations;
    delete config.station_volume;
    delete config.music_assistant;
  }
  for (const k of Object.keys(config)) {
    if (config[k] === "" || config[k] === undefined || config[k] === null) delete config[k];
  }
  return config;
}

class NowPlayingCardEditor extends HTMLElement {
  constructor() {
    super();
    this._config = {};
  }

  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _emit(config) {
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
  }

  connectedCallback() {
    this._ensureForm();
  }

  async _ensureForm() {
    if (customElements.get("ha-form")) return;
    // ha-form is loaded lazily by HA; loading the editor of a built-in card pulls it in.
    try {
      const helpers = await window.loadCardHelpers();
      const card = await helpers.createCardElement({ type: "button", entity: "sun.sun" });
      if (card && card.constructor && card.constructor.getConfigElement) {
        await card.constructor.getConfigElement();
      }
    } catch (e) {
      /* ignore – the form will appear once ha-form is defined */
    }
    await customElements.whenDefined("ha-form");
    this._render();
  }

  _schema(config) {
    const schema = [
      { name: "entity", required: true, selector: { entity: { domain: "media_player" } } },
      { name: "name", selector: { text: {} } },
      { name: "ma_entity", selector: { entity: { domain: "media_player", integration: "music_assistant" } } },
      {
        type: "grid",
        name: "",
        schema: [
          { name: "show_artwork", selector: { boolean: {} } },
          { name: "show_progress", selector: { boolean: {} } },
        ],
      },
      { name: "volume_step",
        selector: { number: { min: 1, max: 10, step: 1, mode: "slider", unit_of_measurement: "%" } } },
      { name: "show_stations", selector: { boolean: {} } },
    ];
    if (config.stations) {
      schema.push(
        { name: "station_volume",
          selector: { number: { min: 0, max: 100, step: 5, mode: "slider", unit_of_measurement: "%" } } },
        { name: "music_assistant", selector: { config_entry: { integration: "music_assistant" } } }
      );
    }
    return schema;
  }

  _render() {
    if (!this._hass || !customElements.get("ha-form")) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => strings(this._hass).editor[s.name] || s.name;
      this._form.addEventListener("value-changed", (ev) => {
        const config = configFromForm(ev.detail.value, this._config);
        this._config = config;
        this._emit(config);
        this._render(); // station fields appear / disappear
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.schema = this._schema(this._config);
    this._form.data = formData(this._config);
  }
}

if (!customElements.get(TAG)) customElements.define(TAG, NowPlayingCard);
if (!customElements.get(`${TAG}-editor`)) customElements.define(`${TAG}-editor`, NowPlayingCardEditor);

window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === TAG)) {
  window.customCards.push({
    type: TAG,
    name: "Now Playing Card",
    description: "Cover, title, playback controls and a large volume slider for a media player",
    preview: true,
    documentationURL: "https://github.com/yannick80/ha-now-playing-card",
  });
}

console.info(`%c ${TAG} %c ${VERSION} `, "color:#fff;background:#555;font-weight:700", "color:#555;background:#eee");

// Test hook: only active when evaluated with a CommonJS-style `module` (node tests)
if (typeof module !== "undefined" && module && module.exports) {
  module.exports = { NowPlayingCard: NowPlayingCard, NowPlayingCardEditor: NowPlayingCardEditor,
    mediaPosition: mediaPosition, formData: formData, configFromForm: configFromForm };
}
})();
