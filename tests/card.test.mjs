// Card tests: `node --test tests/*.mjs` – no npm dependencies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const CARD_DIR = new URL("../dist/", import.meta.url);
const CARD_FILES = readdirSync(CARD_DIR).filter((f) => f.endsWith(".js"));
const SOURCE = readFileSync(new URL("now-playing-card.js", CARD_DIR), "utf8");

const ALL = 1 | 4 | 8 | 16 | 32 | 128 | 256 | 4096 | 16384;

// ------------------------------------------------------------ minimal DOM stub

class FakeEl {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.textContent = "";
    this._html = "";
    this.hidden = false;
    this.disabled = false;
    this.attributes = {};
    this.children = [];
    this.listeners = {};
    this.style = {};
    const set = new Set();
    this.classList = {
      add: (c) => set.add(c),
      remove: (c) => set.delete(c),
      contains: (c) => set.has(c),
      toggle: (c, force) => {
        const on = force === undefined ? !set.has(c) : !!force;
        if (on) set.add(c); else set.delete(c);
        return on;
      },
    };
  }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = v; this.children = []; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return k in this.attributes ? this.attributes[k] : null; }
  addEventListener(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
  appendChild(c) { this.children.push(c); return c; }
  getBoundingClientRect() { return { left: 100, width: 200, top: 0, height: 40 }; }
  setPointerCapture() {}
  fire(type, ev = {}) {
    const e = { preventDefault() {}, button: 0, pointerId: 1, ...ev };
    (this.listeners[type] || []).forEach((fn) => fn(e));
  }
}

class FakeRoot {
  constructor() { this._html = ""; this._els = {}; }
  set innerHTML(html) { this._html = html; this._els = {}; }
  get innerHTML() { return this._html; }
  querySelector(sel) {
    const found = sel.startsWith(".")
      ? new RegExp(`class="([^"]*\\s)?${sel.slice(1)}(\\s[^"]*)?"`).test(this._html)
      : this._html.includes(`<${sel}`);
    if (!found) return null;
    if (!this._els[sel]) this._els[sel] = new FakeEl(sel.replace(/^\./, "div"));
    return this._els[sel];
  }
}

function makeContext(extra = {}) {
  const registry = new Map();
  class HTMLElement {
    constructor() { this.dispatched = []; this.children = []; }
    attachShadow() { this.shadowRoot = new FakeRoot(); return this.shadowRoot; }
    dispatchEvent(ev) { this.dispatched.push(ev); return true; }
    appendChild(c) { this.children.push(c); return c; }
  }
  const ctx = {
    console: { info() {}, error(...a) { ctx.__errors.push(a); }, warn() {} },
    __errors: [],
    HTMLElement,
    PointerEvent: function PointerEvent() {},
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    customElements: {
      get: (t) => registry.get(t),
      define: (t, c) => { if (registry.has(t)) throw new Error(`already defined: ${t}`); registry.set(t, c); },
      whenDefined: () => new Promise(() => {}), // ha-form never arrives in tests
    },
    document: { createElement: (t) => { const C = registry.get(t); return C ? new C() : new FakeEl(t); } },
    setInterval: () => 1,
    clearInterval: () => {},
    Intl, Date, Math, JSON, Number, String, Object, Array, Promise, Error, RegExp, Set, isNaN, parseFloat,
    ...extra,
  };
  ctx.window = ctx;
  return vm.createContext(ctx);
}

function loadCard() {
  const ctx = makeContext({ module: { exports: {} } });
  vm.runInContext(SOURCE, ctx, { filename: "now-playing-card.js" });
  return ctx;
}

// ------------------------------------------------------------ mock hass

function mkHass(entities, lang = "de") {
  const hass = {
    locale: { language: lang }, language: lang,
    states: {},
    calls: [],
    callService(domain, service, data) { hass.calls.push({ domain, service, data }); return Promise.resolve(); },
    formatEntityState: (s) => ({ off: "Aus", idle: "Untätig", unavailable: "Nicht verfügbar" })[s.state] || s.state,
  };
  for (const [id, [state, attributes]] of Object.entries(entities)) {
    hass.states[id] = { entity_id: id, state, attributes: { supported_features: ALL, ...attributes } };
  }
  return hass;
}

const PLAYING = {
  friendly_name: "Büro", volume_level: 0.35, is_volume_muted: false,
  media_title: "Song", media_artist: "Artist", media_album_name: "Album", app_name: "Spotify",
  media_duration: 200, media_position: 50, media_position_updated_at: new Date().toISOString(),
  entity_picture: "/api/media_player_proxy/media_player.buro?token=x",
};

function render(ctx, config, hass) {
  const Card = ctx.customElements.get("now-playing-card");
  const card = new Card();
  card.setConfig({ type: "custom:now-playing-card", ...config });
  card.hass = hass;
  return view(card);
}

function view(card) {
  const q = (s) => card.shadowRoot.querySelector(s);
  return {
    card,
    q,
    warning: q(".warning") && q(".warning").textContent,
    title: q(".title") && q(".title").textContent,
    artist: q(".artist") && q(".artist").textContent,
    meta: q(".meta") && q(".meta").textContent,
    hidden: (s) => q(s).hidden,
    pct: q(".pct") && q(".pct").textContent,
  };
}

// ------------------------------------------------------------ old WebViews

test("all card files evaluate as classic scripts in one shared context, twice", () => {
  const ctx = makeContext();
  for (let i = 0; i < 2; i++) {
    for (const f of CARD_FILES) {
      vm.runInContext(readFileSync(new URL(f, CARD_DIR), "utf8"), ctx, { filename: f });
    }
  }
  assert.ok(ctx.customElements.get("now-playing-card"));
  assert.ok(ctx.customElements.get("now-playing-card-editor"));
  assert.equal(ctx.window.customCards.filter((c) => c.type === "now-playing-card").length, 1);
});

test("source uses no syntax newer than ES2019", () => {
  const code = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  const forbidden = [
    [/\?\.(?!\d)/, "optional chaining ?."],
    [/\?\?/, "nullish coalescing ??"],
    [/(\|\||&&)=/, "logical assignment"],
    [/\.at\(/, ".at()"],
    [/\.replaceAll\(/, "replaceAll"],
    [/this\.#\w|^\s*(static\s+)?#\w+\s*[=(;]/m, "#private class members"],
  ];
  for (const [re, name] of forbidden) assert.doesNotMatch(code, re, `forbidden syntax: ${name}`);
});

test("whole file is wrapped in its own function scope", () => {
  const code = SOURCE.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, "").trim();
  assert.match(code, /^\(function \(\) \{/);
  assert.match(code, /\}\)\(\);$/);
});

test("every color-mix() has a plain fallback declaration directly before it", () => {
  const lines = SOURCE.replace(/\/\*[\s\S]*?\*\//g, "").split("\n");
  let count = 0;
  lines.forEach((line, i) => {
    const m = line.match(/^\s*([a-z-]+)\s*:.*color-mix\(/);
    if (!m) return;
    count++;
    const prev = lines.slice(0, i).reverse().find((l) => l.trim() !== "");
    assert.ok(prev && new RegExp(`^\\s*${m[1]}\\s*:`).test(prev) && !prev.includes("color-mix("),
      `no fallback before line ${i + 1}: ${line.trim()}`);
  });
  assert.ok(count > 0);
});

test("the card keeps a minimum height of three grid rows outside the sections grid too", () => {
  const root = SOURCE.match(/\n  \.root \{[^}]*\}/)[0];
  // 3 rows of 56 px + 2 gaps of 8 px = 184 px, minus the card's 1 px border top and bottom
  assert.match(root, /min-height: 182px;\n\s*min-height: calc\(3 \* var\(--row-height, 56px\) \+ 2 \* var\(--row-gap, 8px\) - 2 \* var\(--ha-card-border-width, 1px\)\);/);
});

test("CSS avoids flex/grid gap and inset", () => {
  assert.doesNotMatch(SOURCE, /^\s*(gap|inset)\s*:/m);
});

// ------------------------------------------------------------ config & hints

test("without an entity the card shows a hint; unknown entity too", () => {
  const ctx = loadCard();
  assert.equal(render(ctx, {}, mkHass({})).warning, "Kein Mediaplayer ausgewählt");
  assert.equal(render(ctx, { entity: "media_player.nope" }, mkHass({})).warning,
    "Mediaplayer nicht gefunden: media_player.nope");
  assert.equal(render(ctx, {}, mkHass({}, "en")).warning, "No media player selected");
});

test("non-media_player entities are rejected by setConfig", () => {
  const ctx = loadCard();
  const card = new (ctx.customElements.get("now-playing-card"))();
  assert.throws(() => card.setConfig({ entity: "light.kitchen" }), /media_player/);
});

test("card recovers from a hint once the entity appears", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({}));
  assert.ok(r.warning);
  r.card.hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  assert.equal(view(r.card).title, "Song");
});

// ------------------------------------------------------------ rendering

test("playing: title, artist – album, progress, controls, volume; no third line", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  assert.equal(r.title, "Song");
  assert.equal(r.artist, "Artist – Album");
  assert.equal(r.q(".meta"), null, "player · source line is gone");
  assert.equal(r.hidden(".progress"), false);
  assert.match(r.q(".pfill").style.width, /^25(\.\d)?%$/);
  assert.equal(r.hidden(".prev"), false);
  assert.equal(r.hidden(".next"), false);
  assert.equal(r.hidden(".power"), true);
  assert.equal(r.q(".play").getAttribute("aria-label"), "Pause");
  assert.equal(r.hidden(".volume"), false);
  assert.equal(r.pct, "35 %");
  assert.equal(r.q(".sfill").style.width, "35%");
  assert.equal(r.q(".img").getAttribute("src"), PLAYING.entity_picture);
  assert.equal(r.hidden(".bg"), false);
  assert.ok(r.q(".root").classList.contains("art"), "light text on the cover");
});

test("custom name replaces the friendly name", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro", name: "Arbeitszimmer" },
    mkHass({ "media_player.buro": ["idle", { friendly_name: "Büro" }] }));
  assert.equal(r.title, "Arbeitszimmer");
});

test("show_artwork and show_progress can be switched off", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro", show_artwork: false, show_progress: false },
    mkHass({ "media_player.buro": ["playing", PLAYING] }));
  assert.equal(r.hidden(".bg"), true);
  assert.equal(r.q(".root").classList.contains("art"), false);
  assert.equal(r.hidden(".progress"), true);
});

test("off: name and state, only the power button, no volume", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro" },
    mkHass({ "media_player.buro": ["off", { ...PLAYING }] }));
  assert.equal(r.title, "Büro");
  assert.equal(r.artist, "Aus");
  assert.equal(r.hidden(".power"), false);
  assert.equal(r.hidden(".play"), true);
  assert.equal(r.hidden(".prev"), true);
  assert.equal(r.hidden(".volume"), true);
  assert.equal(r.hidden(".progress"), true);
  assert.equal(r.hidden(".bg"), true, "no stale cover while off");
});

test("unavailable: no controls at all", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro" },
    mkHass({ "media_player.buro": ["unavailable", { friendly_name: "Büro" }] }));
  assert.equal(r.artist, "Nicht verfügbar");
  assert.equal(r.hidden(".controls"), true);
  assert.equal(r.hidden(".volume"), true);
});

test("idle without volume_level hides the slider but offers play", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro" },
    mkHass({ "media_player.buro": ["idle", { friendly_name: "Büro" }] }));
  assert.equal(r.q(".play").getAttribute("aria-label"), "Wiedergabe");
  assert.equal(r.hidden(".volume"), true);
});

test("buttons follow supported_features", () => {
  const ctx = loadCard();
  // radio: pause/stop/play and volume, no track skipping
  const r = render(ctx, { entity: "media_player.radio" },
    mkHass({ "media_player.radio": ["playing", { ...PLAYING, supported_features: 4 | 4096 | 16384 }] }));
  assert.equal(r.hidden(".prev"), true);
  assert.equal(r.hidden(".next"), true);
  assert.equal(r.q(".play").getAttribute("aria-label"), "Stopp");
});

test("controls sit in the bottom bar next to the volume, not on the cover", () => {
  const head = SOURCE.match(/<div class="head">[\s\S]*?\n    <\/div>\n/)[0];
  assert.doesNotMatch(head, /class="controls"/);
  const bar = SOURCE.match(/<div class="bar">[\s\S]*?\n    <\/div>\n/)[0];
  assert.match(bar, /class="controls"[\s\S]*class="volume"/);
  assert.match(bar, /class="btn step minus"[\s\S]*class="slider"[\s\S]*class="pct"[\s\S]*class="btn step plus"/,
    "−, slider with the percent inside, +");
});

test("the bar is 64 px high; play is the widest button and buttons shrink instead of overflowing", () => {
  assert.match(SOURCE, /\n  \.bar \{[^}]*height: 64px;/);
  assert.match(SOURCE, /\n  \.btn \{[^}]*width: 44px;[^}]*height: 64px;/);
  assert.match(SOURCE, /\n  \.btn\.main \{\s*width: 84px;/);
  assert.match(SOURCE, /\n  \.btn\.step \{\s*width: 52px;/);
});

test("radio stream: no previous/next, play/pause stays", () => {
  const ctx = loadCard();
  const radio = { ...PLAYING, media_content_id: "library://radio/3", media_duration: undefined };
  let r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", radio] }));
  assert.equal(r.hidden(".prev"), true);
  assert.equal(r.hidden(".next"), true);
  assert.equal(r.hidden(".play"), false);
  r = render(ctx, { entity: "media_player.buro" },
    mkHass({ "media_player.buro": ["paused", { ...PLAYING, media_content_id: "tunein--x://radio/s1" }] }));
  assert.equal(r.hidden(".prev"), true, "paused radio too, other providers too");
  r = render(ctx, { entity: "media_player.buro" },
    mkHass({ "media_player.buro": ["playing", { ...PLAYING, media_content_type: "channel" }] }));
  assert.equal(r.hidden(".next"), true, "content type channel");
  r = render(ctx, { entity: "media_player.buro" },
    mkHass({ "media_player.buro": ["playing", { ...PLAYING, media_content_id: "library://track/7" }] }));
  assert.equal(r.hidden(".prev"), false, "a track keeps previous/next");
  assert.equal(r.hidden(".next"), false);
});

test("idle without media: play, but nothing to skip", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro" },
    mkHass({ "media_player.buro": ["idle", { friendly_name: "Büro", volume_level: 0.5 }] }));
  assert.equal(r.hidden(".play"), false);
  assert.equal(r.hidden(".prev"), true);
  assert.equal(r.hidden(".next"), true);
});

test("off and unavailable: the bottom bar only holds what is left", () => {
  const ctx = loadCard();
  const off = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["off", { ...PLAYING }] }));
  assert.equal(off.hidden(".bar"), false, "power button");
  const gone = render(ctx, { entity: "media_player.buro" },
    mkHass({ "media_player.buro": ["unavailable", { friendly_name: "Büro" }] }));
  assert.equal(gone.hidden(".bar"), true);
});

test("a broken cover falls back to the plain card", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  r.q(".img").fire("error");
  assert.equal(r.hidden(".bg"), true);
  assert.equal(r.q(".root").classList.contains("art"), false);
});

// ------------------------------------------------------------ cover colour

// canvas stub: getImageData returns `pixels` (flat RGBA list) as the image
function withCanvasPixels(ctx, pixels) {
  const make = ctx.document.createElement;
  ctx.document.createElement = (t) => (t !== "canvas" ? make(t) : {
    getContext: () => ({ drawImage() {}, getImageData: () => ({ data: pixels }) }),
  });
}

function rgbOf(text) {
  return text.match(/\d+/g).map(Number);
}

function lightness([r, g, b]) {
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 510;
}

// canvas stub: getImageData returns `pixel` for every pixel, or throws (tainted)
function withCanvas(ctx, pixel) {
  const make = ctx.document.createElement;
  ctx.document.createElement = (t) => {
    if (t !== "canvas") return make(t);
    return {
      getContext: () => ({
        drawImage() {},
        getImageData(x, y, w, h) {
          if (!pixel) throw new Error("SecurityError: tainted canvas");
          const data = [];
          for (let i = 0; i < w * h; i++) data.push(...pixel);
          return { data };
        },
      }),
    };
  };
}

test("the background takes the cover's main colour once it has loaded", () => {
  const ctx = loadCard();
  withCanvas(ctx, [10, 20, 30, 255]);
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  assert.equal(r.q(".bg").style.backgroundColor, undefined, "no colour before the cover has loaded");
  r.q(".img").fire("load");
  assert.equal(r.q(".bg").style.backgroundColor, "rgb(10, 20, 30)");
  assert.equal(r.q(".fade").style.backgroundImage,
    "linear-gradient(to right, rgb(10, 20, 30), rgba(10, 20, 30, 0.85) 25%, rgba(10, 20, 30, 0.45) 60%, rgba(10, 20, 30, 0))");
});

test("a new cover brings a new colour; a known cover gets it immediately", () => {
  const ctx = loadCard();
  withCanvas(ctx, [10, 20, 30, 255]);
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  r.q(".img").fire("load");
  withCanvas(ctx, [200, 100, 50, 255]);
  r.card.hass = mkHass({ "media_player.buro": ["playing", { ...PLAYING, entity_picture: "/b.jpg" }] });
  assert.equal(r.q(".bg").style.backgroundColor, "rgb(10, 20, 30)", "old colour stays while the new cover loads");
  r.q(".img").fire("load");
  assert.equal(r.q(".bg").style.backgroundColor, "rgb(131, 65, 33)", "darkened for white text");
  r.card.hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  assert.equal(r.q(".bg").style.backgroundColor, "rgb(10, 20, 30)", "cached colour, no reload needed");
});

test("a logo on a white ground gives its brand colour, not white or grey", () => {
  const ctx = loadCard();
  const pixels = [];
  for (let i = 0; i < 200; i++) pixels.push(255, 255, 255, 255); // white ground
  for (let i = 0; i < 40; i++) pixels.push(200, 30, 40, 255);    // red letters
  for (let i = 0; i < 16; i++) pixels.push(59, 130, 196, 255);   // a little blue
  withCanvasPixels(ctx, pixels);
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  r.q(".img").fire("load");
  const rgb = rgbOf(r.q(".bg").style.backgroundColor);
  assert.ok(rgb[0] > 2 * rgb[1] && rgb[0] > 2 * rgb[2], `red expected, got ${rgb}`);
  assert.ok(lightness(rgb) <= 0.321, "dark enough for white text");
});

test("thin coloured letters in many shades still beat a large white ground", () => {
  const ctx = loadCard();
  const pixels = [];
  for (let i = 0; i < 220; i++) pixels.push(255, 255, 255, 255);
  // anti-aliased red letters: every pixel a slightly different red/pink
  for (let i = 0; i < 36; i++) pixels.push(200 + i, 20 + i * 4, 30 + i * 4, 255);
  withCanvasPixels(ctx, pixels);
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  r.q(".img").fire("load");
  const rgb = rgbOf(r.q(".bg").style.backgroundColor);
  assert.ok(rgb[0] > 1.5 * rgb[1] && rgb[0] > 1.5 * rgb[2], `red expected, got ${rgb}`);
});

test("a few coloured specks on a grey photo do not tint the card", () => {
  const ctx = loadCard();
  const pixels = [];
  for (let i = 0; i < 250; i++) pixels.push(120, 120, 120, 255);
  for (let i = 0; i < 6; i++) pixels.push(255, 0, 0, 255);
  withCanvasPixels(ctx, pixels);
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  r.q(".img").fire("load");
  assert.equal(r.q(".bg").style.backgroundColor, "rgb(82, 82, 82)", "neutral grey 120, darkened");
});

test("an all-white cover gives a neutral dark grey", () => {
  const ctx = loadCard();
  const pixels = [];
  for (let i = 0; i < 256; i++) pixels.push(255, 255, 255, 255);
  withCanvasPixels(ctx, pixels);
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  r.q(".img").fire("load");
  assert.equal(r.q(".bg").style.backgroundColor, "rgb(82, 82, 82)");
});

test("a late colour for a cover that is no longer shown is ignored", () => {
  const ctx = loadCard();
  const probes = [];
  const make = ctx.document.createElement;
  withCanvas(ctx, null); // tainted -> CORS probe
  const viaCanvas = ctx.document.createElement;
  ctx.document.createElement = (t) => { const el = viaCanvas(t); if (t === "img") probes.push(el); return el; };
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  r.q(".img").fire("load");
  assert.equal(probes.length, 1);
  r.card.hass = mkHass({ "media_player.buro": ["playing", { ...PLAYING, entity_picture: "/b.jpg" }] });
  ctx.document.createElement = make;
  withCanvas(ctx, [1, 2, 3, 255]);
  probes[0].fire("load"); // colour of the old cover arrives late
  assert.equal(r.q(".bg").style.backgroundColor, undefined);
});

test("an unreadable cross-origin cover is retried with CORS, then falls back to neutral", () => {
  const ctx = loadCard();
  withCanvas(ctx, null);
  const probes = [];
  const viaCanvas = ctx.document.createElement;
  ctx.document.createElement = (t) => { const el = viaCanvas(t); if (t === "img") probes.push(el); return el; };
  const pic = "https://cdn.example.com/cover.jpg";
  const r = render(ctx, { entity: "media_player.buro" },
    mkHass({ "media_player.buro": ["playing", { ...PLAYING, entity_picture: pic }] }));
  r.q(".img").fire("load");
  assert.equal(probes.length, 1);
  assert.equal(probes[0].crossOrigin, "anonymous");
  assert.equal(probes[0].getAttribute("src"), pic);
  assert.equal(r.q(".img").crossOrigin, undefined, "the visible cover never needs CORS");
  probes[0].fire("error");
  assert.equal(r.q(".bg").style.backgroundColor, "");
  assert.equal(r.q(".fade").style.backgroundImage, "");
});

test("render errors are shown inside the card instead of throwing", () => {
  const ctx = loadCard();
  const hass = mkHass({});
  Object.defineProperty(hass, "states", { get() { throw new Error("boom"); } });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  assert.match(r.warning, /boom/);
  assert.ok(ctx.__errors.length > 0);
});

// ------------------------------------------------------------ actions

test("play/pause, prev, next and power call the right services", () => {
  const ctx = loadCard();
  const hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  r.q(".play").fire("click");
  r.q(".prev").fire("click");
  r.q(".next").fire("click");
  assert.deepEqual(hass.calls.map((c) => c.service),
    ["media_pause", "media_previous_track", "media_next_track"]);
  assert.ok(hass.calls.every((c) => c.domain === "media_player" && c.data.entity_id === "media_player.buro"));

  const off = mkHass({ "media_player.buro": ["off", PLAYING] });
  r.card.hass = off;
  r.q(".power").fire("click");
  assert.equal(off.calls[0].service, "turn_on");
});

test("clicking title or artist opens more-info", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  r.q(".info").fire("click");
  const ev = r.card.dispatched.find((e) => e.type === "hass-more-info");
  assert.ok(ev);
  assert.equal(ev.detail.entityId, "media_player.buro");
});

// ------------------------------------------------------------ volume slider

test("tapping the slider does nothing, also right next to + and with a slightly moving finger", () => {
  const ctx = loadCard();
  const hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  const s = r.q(".slider"); // left 100, width 200
  for (const [down, up] of [[299, 299], [250, 250], [101, 101], [295, 288]]) {
    s.fire("pointerdown", { clientX: down });
    s.fire("pointermove", { clientX: up });
    s.fire("pointerup", { clientX: up });
    assert.equal(r.q(".pct").textContent, "35 %");
  }
  s.fire("pointermove", { clientX: 150 }); // mouse passing over, no button down
  assert.equal(r.q(".pct").textContent, "35 %");
  assert.equal(hass.calls.length, 0);
});

test("dragging changes the volume from where it is, not to where the finger is", () => {
  const ctx = loadCard();
  const hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  const s = r.q(".slider");
  s.fire("pointerdown", { clientX: 290 }); // next to +, where a jump would mean 95 %
  s.fire("pointermove", { clientX: 299 });
  assert.equal(r.q(".pct").textContent, "36 %", "starts without a jump");
  s.fire("pointermove", { clientX: 262 }); // 20 px past the 8 px threshold to the left of 298
  s.fire("pointerup", { clientX: 262 });
  assert.equal(r.q(".pct").textContent, "17 %");
  assert.equal(hass.calls[hass.calls.length - 1].data.volume_level, 0.17);
});

test("a short slider still needs 200 px for the whole range", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing", PLAYING] }));
  const s = r.q(".slider");
  s.getBoundingClientRect = () => ({ left: 100, width: 50, top: 0, height: 64 });
  s.fire("pointerdown", { clientX: 110 });
  s.fire("pointermove", { clientX: 138 });
  assert.equal(r.q(".pct").textContent, "45 %");
});

test("dragging sends live updates and the final value once", () => {
  const ctx = loadCard();
  const hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  const s = r.q(".slider");
  s.fire("pointerdown", { clientX: 120 });
  s.fire("pointermove", { clientX: 400 }); // beyond the right edge
  s.fire("pointerup", { clientX: 400 });
  const vols = hass.calls.map((c) => c.data.volume_level);
  assert.deepEqual(vols, [1], "live value 1 already sent, no duplicate on release");
});

test("pointercancel (page scroll) changes nothing", () => {
  const ctx = loadCard();
  const hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  const s = r.q(".slider");
  s.fire("pointerdown", { clientX: 280 });
  s.fire("pointercancel");
  s.fire("pointermove", { clientX: 120 });
  assert.equal(hass.calls.length, 0);
  assert.equal(r.q(".pct").textContent, "35 %");
});

test("the user's value stays until Home Assistant confirms it", () => {
  const ctx = loadCard();
  const hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  const s = r.q(".slider");
  s.fire("pointerdown", { clientX: 200 });
  s.fire("pointerup", { clientX: 238 }); // 30 px past the threshold = +15 %
  r.card.hass = mkHass({ "media_player.buro": ["playing", PLAYING] }); // old value 0.35 still
  assert.equal(r.q(".pct").textContent, "50 %");
  r.card.hass = mkHass({ "media_player.buro": ["playing", { ...PLAYING, volume_level: 0.5 }] });
  r.card.hass = mkHass({ "media_player.buro": ["playing", { ...PLAYING, volume_level: 0.42 }] });
  assert.equal(r.q(".pct").textContent, "42 %", "after confirmation external changes show again");
});

// fake timers: run(ms) fires what is due, in order
function withTimers(ctx) {
  let now = 0;
  let id = 0;
  let jobs = [];
  ctx.setTimeout = (fn, ms) => { jobs.push({ id: ++id, at: now + ms, fn }); return id; };
  ctx.clearTimeout = (x) => { jobs = jobs.filter((j) => j.id !== x); };
  return {
    pending: () => jobs.length,
    run(ms) {
      const until = now + ms;
      for (;;) {
        const j = jobs.filter((x) => x.at <= until).sort((a, b) => a.at - b.at)[0];
        if (!j) break;
        jobs = jobs.filter((x) => x !== j);
        now = j.at;
        j.fn();
      }
      now = until;
    },
  };
}

function tap(el) {
  el.fire("pointerdown");
  el.fire("pointerup");
  el.fire("click");
}

test("+ and − change the volume by 2 %, or by volume_step", () => {
  const ctx = loadCard();
  withTimers(ctx);
  const hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  tap(r.q(".plus"));
  tap(r.q(".plus"));
  assert.equal(r.pct, "35 %");
  assert.equal(r.q(".pct").textContent, "39 %", "taps add up before Home Assistant answers");
  tap(r.q(".minus"));
  assert.deepEqual(hass.calls.map((c) => [c.service, c.data.volume_level]),
    [["volume_set", 0.37], ["volume_set", 0.39], ["volume_set", 0.37]]);
  const h5 = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r5 = render(ctx, { entity: "media_player.buro", volume_step: 5 }, h5);
  tap(r5.q(".minus"));
  assert.equal(h5.calls[0].data.volume_level, 0.3);
});

test("+ and − stop at 0 and 100 % without sending", () => {
  const ctx = loadCard();
  withTimers(ctx);
  for (const [level, button] of [[0, ".minus"], [1, ".plus"]]) {
    const hass = mkHass({ "media_player.buro": ["playing", { ...PLAYING, volume_level: level }] });
    tap(render(ctx, { entity: "media_player.buro" }, hass).q(button));
    assert.equal(hass.calls.length, 0);
  }
});

test("holding + repeats, ends on release and sends the final value", () => {
  const ctx = loadCard();
  const timers = withTimers(ctx);
  const hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  const plus = r.q(".plus");
  plus.fire("pointerdown");
  timers.run(400);
  assert.equal(hass.calls.length, 0, "not yet a long press");
  timers.run(500); // steps at 450, 650 and 850 ms
  assert.equal(r.q(".pct").textContent, "41 %");
  plus.fire("pointerup");
  plus.fire("click");
  timers.run(2000);
  assert.equal(r.q(".pct").textContent, "41 %", "no extra step from the click, no steps after release");
  assert.equal(hass.calls[hass.calls.length - 1].data.volume_level, 0.41);
  assert.equal(timers.pending(), 0);
});

test("a scroll that starts on + changes nothing; removing the card ends a long press", () => {
  const ctx = loadCard();
  const timers = withTimers(ctx);
  const hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  r.q(".plus").fire("pointerdown");
  r.q(".plus").fire("pointercancel");
  timers.run(2000);
  assert.equal(hass.calls.length, 0);
  r.q(".plus").fire("pointerdown");
  timers.run(500);
  r.card.disconnectedCallback();
  const n = hass.calls.length;
  timers.run(2000);
  assert.equal(hass.calls.length, n);
});

test("muted: crossed-out speaker, and changing the volume turns the sound back on once", () => {
  const ctx = loadCard();
  withTimers(ctx);
  const hass = mkHass({ "media_player.buro": ["playing", { ...PLAYING, is_volume_muted: true }] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  assert.equal(r.hidden(".moff"), false);
  assert.match(r.q(".slider").getAttribute("aria-label"), /stumm/);
  tap(r.q(".plus"));
  tap(r.q(".plus"));
  assert.deepEqual(hass.calls.map((c) => c.service), ["volume_mute", "volume_set", "volume_set"]);
  assert.equal(hass.calls[0].data.is_volume_muted, false);
  r.card.hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  assert.equal(r.hidden(".moff"), true);
});

test("arrow keys change the volume in 5 % steps", () => {
  const ctx = loadCard();
  const hass = mkHass({ "media_player.buro": ["playing", PLAYING] });
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  r.q(".slider").fire("keydown", { key: "ArrowRight" });
  assert.equal(hass.calls[0].data.volume_level, 0.4);
  r.q(".slider").fire("keydown", { key: "Home" });
  assert.equal(hass.calls[1].data.volume_level, 0);
});

// ------------------------------------------------------------ sizes & stub

test("card provides sizes for sections and masonry", () => {
  const ctx = loadCard();
  const card = new (ctx.customElements.get("now-playing-card"))();
  assert.equal(typeof card.getCardSize(), "number");
  assert.equal(card.getGridOptions().columns, 12);
  assert.equal(card.getGridOptions().rows, 3, "fixed height, no jumping between tracks");
  assert.equal(card.getGridOptions().min_rows, 3);
});

test("getStubConfig prefers a playing media player and never throws", () => {
  const ctx = loadCard();
  const Card = ctx.customElements.get("now-playing-card");
  const hass = mkHass({ "media_player.a": ["off", {}], "media_player.b": ["playing", {}], "light.x": ["on", {}] });
  assert.equal(Card.getStubConfig(hass).entity, "media_player.b");
  assert.equal(Card.getStubConfig({}).entity, "");
  assert.equal(Card.getStubConfig(undefined).entity, "");
});

// ------------------------------------------------------------ editor

test("editor works while ha-form is not defined", () => {
  const ctx = loadCard();
  const editor = new (ctx.customElements.get("now-playing-card-editor"))();
  editor.hass = mkHass({});
  editor.setConfig({ type: "custom:now-playing-card", entity: "media_player.buro" });
  editor.connectedCallback();
  assert.equal(editor.children.length, 0);
});

// ------------------------------------------------------------ radio stations

// Radio favourites as music_assistant.get_library returns them (shape from a real instance)
const FAVORITES = [
  { media_type: "radio", uri: "library://radio/4", name: "80er-Radio harmony", version: "",
    image: "https://cdn-profiles.tunein.com/s8460/images/logoq.png", favorite: true, explicit: null },
  { media_type: "radio", uri: "library://radio/5", name: "Hit Radio FFH", version: "",
    image: "https://cdn-profiles.tunein.com/s17490/images/logoq.png", favorite: true, explicit: null },
  { media_type: "radio", uri: "library://radio/2", name: "hr1", version: "",
    image: "https://cdn-profiles.tunein.com/s7866/images/logoq.png", favorite: true, explicit: null },
  { media_type: "radio", uri: "library://radio/3", name: "hr3 Mittelhessen", version: "",
    image: "https://cdn-radiotime-logos.tunein.com/s57109q.png", favorite: true, explicit: null },
  { media_type: "radio", uri: "library://radio/6", name: "SWR3", version: "", image: null, favorite: true, explicit: null },
];

// hass with a Music Assistant mock: config_entries/get over the websocket,
// get_library with return_response, everything else recorded in hass.calls
function mkRadioHass(entities = { "media_player.buro": ["playing", PLAYING] }, opts = {}) {
  const hass = mkHass(entities);
  hass.ws = [];
  hass.callWS = (msg) => {
    hass.ws.push(msg);
    return Promise.resolve(opts.noEntry ? [] : [{ entry_id: "01JMASS", domain: "music_assistant", state: "loaded" }]);
  };
  hass.callService = (domain, service, data, target, notify, returnResponse) => {
    hass.calls.push({ domain, service, data, target, returnResponse });
    if (service === "get_library") {
      if (opts.fail) return Promise.reject(new Error("Music Assistant not ready"));
      return Promise.resolve({ context: {}, response: { items: FAVORITES.slice(0, data.limit), limit: data.limit } });
    }
    return Promise.resolve();
  };
  return hass;
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function stations(r) {
  return r.q(".stations").children.filter((c) => c.className === "station");
}

function stationName(b) {
  return b.children.find((c) => c.className === "sname").textContent;
}

test("with stations the cover area shrinks to 148 px and the station row gets 98 px", async () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites" }, mkRadioHass());
  assert.ok(r.q(".frame").classList.contains("has-stations"));
  assert.match(SOURCE, /\.frame\.has-stations \.root \{\s*min-height: 148px;/);
  assert.match(SOURCE, /\.stations \{[^}]*height: 98px;/);
  const plain = render(loadCard(), { entity: "media_player.buro" }, mkRadioHass());
  assert.equal(plain.q(".frame").classList.contains("has-stations"), false);
});

test("without stations the strip stays hidden and the card is three rows high", () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro" }, mkRadioHass());
  assert.equal(r.hidden(".stations"), true);
  assert.equal(r.card.getGridOptions().rows, 3);
});

test("stations: favorites shows the first four radio favourites with logo and name", async () => {
  const ctx = loadCard();
  const hass = mkRadioHass();
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites" }, hass);
  assert.equal(r.card.getGridOptions().rows, 4, "one more row for the strip");
  assert.equal(r.card.getGridOptions().min_rows, 4);
  assert.equal(r.hidden(".stations"), false);
  assert.equal(r.q(".stations").children[0].textContent, "Sender werden geladen …");
  await flush();
  const b = stations(r);
  assert.deepEqual(b.map(stationName), ["80er-Radio harmony", "Hit Radio FFH", "hr1", "hr3 Mittelhessen"]);
  const logo = b[3].children.find((c) => c.className === "logo");
  const front = logo.children.find((c) => c.className === "lfg");
  assert.equal(front.getAttribute("src"), FAVORITES[3].image);
  assert.equal(logo.textContent, "hr3", "initials stay underneath in case the logo fails");
  assert.equal(JSON.stringify(hass.ws), JSON.stringify([{ type: "config_entries/get", domain: "music_assistant" }]));
  const lib = hass.calls.filter((c) => c.service === "get_library");
  assert.equal(lib.length, 1);
  assert.equal(lib[0].domain, "music_assistant");
  assert.equal(lib[0].data.config_entry_id, "01JMASS");
  assert.equal(lib[0].data.media_type, "radio");
  assert.equal(lib[0].data.favorite, true);
  assert.equal(lib[0].returnResponse, true);
});

test("tapping a station sets the volume first, then plays it on the card's player", async () => {
  const ctx = loadCard();
  const hass = mkRadioHass();
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites", station_volume: 20 }, hass);
  await flush();
  hass.calls.length = 0;
  stations(r)[1].fire("click");
  assert.ok(stations(r)[1].classList.contains("active"), "tapped station is highlighted right away");
  await flush();
  assert.deepEqual(hass.calls.map((c) => c.service), ["volume_set", "play_media"]);
  assert.deepEqual({ ...hass.calls[0].data }, { entity_id: "media_player.buro", volume_level: 0.2 });
  assert.equal(hass.calls[1].domain, "music_assistant");
  assert.deepEqual({ ...hass.calls[1].data }, { media_id: "library://radio/5", media_type: "radio" });
  assert.deepEqual({ ...hass.calls[1].target }, { entity_id: "media_player.buro" });
});

test("without station_volume the volume is left alone", async () => {
  const ctx = loadCard();
  const hass = mkRadioHass();
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites" }, hass);
  await flush();
  hass.calls.length = 0;
  stations(r)[0].fire("click");
  await flush();
  assert.deepEqual(hass.calls.map((c) => c.service), ["play_media"]);
});

test("a station list picks favourites by name, with its own volume; unknown names are disabled", async () => {
  const ctx = loadCard();
  const hass = mkRadioHass();
  const r = render(ctx, { entity: "media_player.buro", station_volume: 15,
    stations: ["HR3 mittelhessen", { name: "SWR3", volume: 30 }, "Radio Bob"] }, hass);
  await flush();
  const b = stations(r);
  assert.deepEqual(b.map(stationName), ["HR3 mittelhessen", "SWR3", "Radio Bob"]);
  assert.equal(b[2].disabled, true);
  assert.match(b[2].title, /kein Radio-Favorit/);
  hass.calls.length = 0;
  b[1].fire("click");
  await flush();
  assert.equal(hass.calls[0].data.volume_level, 0.3, "per-station volume wins");
  assert.equal(hass.calls[1].data.media_id, "library://radio/6");
  hass.calls.length = 0;
  b[2].fire("click");
  await flush();
  assert.equal(hass.calls.length, 0, "a station that is not a favourite does nothing");
});

test("stations with media_id need no Music Assistant lookup", async () => {
  const ctx = loadCard();
  const hass = mkRadioHass();
  const r = render(ctx, { entity: "media_player.buro",
    stations: [{ name: "Radio Bob", media_id: "tunein://radio/s1" }] }, hass);
  await flush();
  assert.deepEqual(stations(r).map(stationName), ["Radio Bob"]);
  assert.equal(hass.ws.length + hass.calls.length, 0);
});

test("a configured Music Assistant instance skips the lookup of the config entry", async () => {
  const ctx = loadCard();
  const hass = mkRadioHass();
  render(ctx, { entity: "media_player.buro", stations: "favorites", music_assistant: "01JOTHER" }, hass);
  await flush();
  assert.equal(hass.ws.length, 0);
  assert.equal(hass.calls[0].data.config_entry_id, "01JOTHER");
});

test("all cards on a dashboard share one favourites request", async () => {
  const ctx = loadCard();
  const hass = mkRadioHass();
  render(ctx, { entity: "media_player.buro", stations: "favorites" }, hass);
  render(ctx, { entity: "media_player.buro", stations: "favorites" }, hass);
  await flush();
  assert.equal(hass.calls.filter((c) => c.service === "get_library").length, 1);
});

test("failures and an empty favourites list show a hint in the strip", async () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites" }, mkRadioHass(undefined, { fail: true }));
  await flush();
  assert.equal(r.q(".stations").children[0].textContent, "Radio-Favoriten aus Music Assistant nicht verfügbar");
  const ctx2 = loadCard();
  const r2 = render(ctx2, { entity: "media_player.buro", stations: "favorites" }, mkRadioHass(undefined, { noEntry: true }));
  await flush();
  assert.equal(r2.q(".stations").children[0].textContent, "Radio-Favoriten aus Music Assistant nicht verfügbar");
  assert.ok(ctx.__errors.length > 0);
});

test("the playing station is highlighted by its uri", async () => {
  const ctx = loadCard();
  const hass = mkRadioHass({ "media_player.buro": ["playing",
    { ...PLAYING, media_title: "Some song", media_artist: "Some artist", media_content_id: "library://radio/2" }] });
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites" }, hass);
  await flush();
  assert.deepEqual(stations(r).map((b) => b.classList.contains("active")), [false, false, true, false]);
});

test("a station from the list playing without a radio uri also hides previous/next", async () => {
  const ctx = loadCard();
  const hass = mkRadioHass({ "media_player.buro": ["playing",
    { ...PLAYING, media_title: "Nachrichten", media_artist: "hr3 Mittelhessen", media_content_id: "x-rincon:123" }] });
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites" }, hass);
  await flush();
  assert.equal(r.hidden(".prev"), true);
  assert.equal(r.hidden(".next"), true);
  const plain = render(loadCard(), { entity: "media_player.buro" }, mkHass({ "media_player.buro": ["playing",
    { ...PLAYING, media_artist: "hr3 Mittelhessen", media_content_id: "x-rincon:123" }] }));
  assert.equal(plain.hidden(".prev"), false, "without a station list the name means nothing");
});

test("one background for the whole card: cover behind the stations, no strip, no line between", async () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites" }, mkRadioHass());
  await flush();
  assert.ok(r.q(".frame").classList.contains("art"));
  const html = SOURCE.match(/<div class="frame">[\s\S]*?<\/ha-card>/)[0];
  assert.match(html, /^<div class="frame">\s*<div class="bg"/, "cover belongs to the frame, not to the top area");
  assert.match(html, /class="stations" hidden><\/div>\s*<div class="progress">/, "progress along the card's bottom edge");
  assert.doesNotMatch(SOURCE, /\.stations \{[^}]*(border-top|background)/, "no divider, no background of its own");
  r.card.hass = mkRadioHass({ "media_player.buro": ["off", { ...PLAYING }] });
  assert.equal(r.q(".frame").classList.contains("art"), false);
  assert.equal(r.hidden(".bg"), true, "theme background while there is no cover");
});

test("setConfig rejects stations that are neither a list nor favorites", () => {
  const ctx = loadCard();
  const card = new (ctx.customElements.get("now-playing-card"))();
  assert.throws(() => card.setConfig({ entity: "media_player.buro", stations: 4 }), /stations/);
});

test("editor switch writes stations: favorites with a default volume, and removes it again", () => {
  const ctx = loadCard();
  const { formData, configFromForm } = ctx.module.exports;
  const base = { type: "custom:now-playing-card", entity: "media_player.buro" };
  assert.equal(formData(base).show_stations, false);
  const on = configFromForm({ ...formData(base), show_stations: true }, base);
  assert.equal(on.stations, "favorites");
  assert.equal(on.station_volume, 20);
  assert.equal("show_stations" in on, false, "the switch never ends up in the config");
  const off = configFromForm({ ...formData(on), show_stations: false, music_assistant: "x" }, on);
  assert.equal("stations" in off, false);
  assert.equal("station_volume" in off, false);
  assert.equal("music_assistant" in off, false);
  const yaml = { ...base, stations: ["hr3", "SWR3"], station_volume: 10 };
  const kept = configFromForm({ ...formData(yaml), station_volume: 25 }, yaml);
  assert.deepEqual([...kept.stations], ["hr3", "SWR3"], "a YAML list survives the editor");
  assert.equal(kept.station_volume, 25);
});

test("a station logo sits complete on a blurred copy of itself, so the tile takes its colours", async () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites" }, mkRadioHass());
  await flush();
  const logo = stations(r)[3].children.find((c) => c.className === "logo");
  const imgs = logo.children.map((c) => c.className);
  assert.deepEqual(imgs, ["lbg", "lfg"], "blurred copy behind, logo in front");
  assert.ok(logo.children.every((c) => c.getAttribute("src") === FAVORITES[3].image));
  assert.ok(logo.children.every((c) => !c.crossOrigin), "no CORS needed (TuneIn sends none)");
  assert.equal(logo.children[0].getAttribute("aria-hidden"), "true");
  assert.match(SOURCE, /\.logo \.lfg \{[^}]*top: 2px;[^}]*left: 2px;[^}]*width: calc\(100% - 4px\);[^}]*object-fit: contain;/);
  assert.doesNotMatch(SOURCE, /\.logo img \{[^}]*background: #ffffff/, "no white behind transparent logos");
});

test("a broken station logo removes both images and leaves the initials", async () => {
  const ctx = loadCard();
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites" }, mkRadioHass());
  await flush();
  const logo = stations(r)[0].children.find((c) => c.className === "logo");
  logo.children.forEach((c) => { c.parentNode = logo; });
  logo.removeChild = (c) => { logo.children = logo.children.filter((x) => x !== c); };
  logo.children[1].fire("error");
  assert.equal(logo.children.length, 0);
  assert.equal(logo.textContent, "80e");
});

// ------------------------------------------------------------ two entities, one speaker

// The same speaker from Sonos and from Music Assistant, on one device
function mkPairHass(sonos, mass, opts = {}) {
  const hass = mkRadioHass({ "media_player.buro": sonos, "media_player.buro_2": mass });
  hass.states["media_player.buro_2"].attributes.friendly_name = "Büro";
  hass.states["media_player.buro"].attributes.friendly_name = "Büro";
  hass.entities = {
    "media_player.buro": { entity_id: "media_player.buro", platform: "sonos", device_id: opts.split ? "d1" : "d0" },
    "media_player.buro_2": { entity_id: "media_player.buro_2", platform: "music_assistant", device_id: opts.split ? "d2" : "d0" },
  };
  return hass;
}

const RADIO = { ...PLAYING, media_title: "Nachrichten", media_artist: "hr3 Mittelhessen",
  media_album_name: undefined, media_content_id: "library://radio/3", media_duration: undefined };
const AIRPLAY = { ...PLAYING, media_title: "AirPlay Song", media_artist: "Someone", source: "AirPlay" };

test("Sonos selected, Music Assistant plays radio: the card shows and controls the Music Assistant player", () => {
  const ctx = loadCard();
  const hass = mkPairHass(["idle", { volume_level: 0.4 }], ["playing", RADIO]);
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  assert.equal(r.title, "Nachrichten");
  assert.equal(r.q(".play").getAttribute("aria-label"), "Stopp", "a radio stream is stopped, not paused");
  r.q(".play").fire("click");
  const last = hass.calls[hass.calls.length - 1];
  assert.equal(last.service, "media_stop");
  assert.equal(last.data.entity_id, "media_player.buro_2");
});

test("Sonos selected, AirPlay plays on Sonos: the card shows and controls the Sonos player", () => {
  const ctx = loadCard();
  const hass = mkPairHass(["playing", AIRPLAY], ["idle", { volume_level: 0.4 }]);
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  assert.equal(r.title, "AirPlay Song");
  assert.equal(r.hidden(".prev"), false);
  r.q(".play").fire("click");
  const last = hass.calls[hass.calls.length - 1];
  assert.equal(last.service, "media_pause");
  assert.equal(last.data.entity_id, "media_player.buro");
});

test("Music Assistant selected works the same way round, partner found by name on another device", () => {
  const ctx = loadCard();
  const hass = mkPairHass(["playing", AIRPLAY], ["idle", {}], { split: true });
  const r = render(ctx, { entity: "media_player.buro_2" }, hass);
  assert.equal(r.title, "AirPlay Song");
});

test("both report playing (Sonos plays the Music Assistant stream): Music Assistant wins", () => {
  const ctx = loadCard();
  const hass = mkPairHass(["playing", { ...PLAYING, media_title: "stream" }], ["playing", RADIO]);
  const r = render(ctx, { entity: "media_player.buro" }, hass);
  assert.equal(r.title, "Nachrichten");
});

test("stations always go to the Music Assistant player, even with Sonos selected", async () => {
  const ctx = loadCard();
  const hass = mkPairHass(["playing", AIRPLAY], ["idle", {}]);
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites", station_volume: 20 }, hass);
  await flush();
  stations(r)[0].fire("click");
  await flush();
  const calls = hass.calls.filter((c) => c.service === "volume_set" || c.service === "play_media");
  assert.equal(calls[0].data.entity_id, "media_player.buro_2");
  assert.equal(calls[1].target.entity_id, "media_player.buro_2");
});

test("ma_entity overrides the automatic match; nothing to match keeps one entity", () => {
  const ctx = loadCard();
  const hass = mkPairHass(["idle", {}], ["playing", RADIO], { split: true });
  // move the Music Assistant player to an unrelated id and name
  hass.states["media_player.kitchen"] = { ...hass.states["media_player.buro_2"], entity_id: "media_player.kitchen" };
  hass.states["media_player.kitchen"].attributes = { ...RADIO, friendly_name: "Anders" };
  hass.entities["media_player.kitchen"] = hass.entities["media_player.buro_2"];
  delete hass.states["media_player.buro_2"];
  delete hass.entities["media_player.buro_2"];
  assert.equal(render(ctx, { entity: "media_player.buro" }, hass).title, "Büro", "no partner: own state");
  assert.equal(render(ctx, { entity: "media_player.buro", ma_entity: "media_player.kitchen" }, hass).title, "Nachrichten");
  const card = new (ctx.customElements.get("now-playing-card"))();
  assert.throws(() => card.setConfig({ entity: "media_player.buro", ma_entity: "light.x" }), /ma_entity/);
});

test("the player name stays the configured entity's while the partner is idle", () => {
  const ctx = loadCard();
  const hass = mkPairHass(["idle", {}], ["idle", {}]);
  hass.states["media_player.buro_2"].attributes.friendly_name = "Büro";
  const r = render(ctx, { entity: "media_player.buro", name: "Office" }, hass);
  assert.equal(r.title, "Office");
});

test("Yann's setup: media_player.wohnzimmer (Music Assistant) and media_player.wohnzimmer_wohnzimmer (Sonos)", () => {
  const radio = { ...RADIO, friendly_name: "Wohnzimmer" };
  const mk = (sonosName, opts = {}) => {
    const hass = mkRadioHass({ "media_player.wohnzimmer_wohnzimmer": ["idle", { friendly_name: sonosName }],
      "media_player.wohnzimmer": ["playing", radio], "media_player.kueche": ["idle", { friendly_name: "Küche" }] });
    hass.entities = {
      "media_player.wohnzimmer_wohnzimmer": { platform: "sonos", device_id: "sonos1" },
      "media_player.wohnzimmer": { platform: "music_assistant", device_id: "ma1" },
      "media_player.kueche": { platform: "music_assistant", device_id: "ma2" },
    };
    hass.devices = { sonos1: { name: opts.device || "Wohnzimmer" }, ma1: { name: "Wohnzimmer" }, ma2: { name: "Küche" } };
    return hass;
  };
  const ctx = loadCard();
  // friendly name with the device name in front
  assert.equal(render(ctx, { entity: "media_player.wohnzimmer_wohnzimmer" }, mk("Wohnzimmer Wohnzimmer")).title, "Nachrichten");
  // a different friendly name, but the device name matches
  assert.equal(render(ctx, { entity: "media_player.wohnzimmer_wohnzimmer" }, mk("Sonos Five")).title, "Nachrichten");
  // nothing in the names matches, only the entity ids
  assert.equal(render(ctx, { entity: "media_player.wohnzimmer_wohnzimmer" }, mk("Sonos Five", { device: "Sonos" })).title,
    "Nachrichten");
  // and from the Music Assistant side
  const hass = mk("Wohnzimmer Wohnzimmer");
  hass.states["media_player.wohnzimmer"] = { ...hass.states["media_player.wohnzimmer"], state: "idle" };
  hass.states["media_player.wohnzimmer_wohnzimmer"] = { ...hass.states["media_player.wohnzimmer_wohnzimmer"],
    state: "playing", attributes: { ...AIRPLAY, friendly_name: "Wohnzimmer Wohnzimmer" } };
  assert.equal(render(ctx, { entity: "media_player.wohnzimmer" }, hass).title, "AirPlay Song");
});

test("switching to AirPlay on Sonos clears the station highlight (Music Assistant still holds the radio)", async () => {
  const ctx = loadCard();
  const hass = mkPairHass(["playing", AIRPLAY], ["paused", RADIO]);
  const r = render(ctx, { entity: "media_player.buro", stations: "favorites" }, hass);
  await flush();
  assert.equal(r.title, "AirPlay Song");
  assert.deepEqual(stations(r).map((b) => b.classList.contains("active")), [false, false, false, false]);
  // radio playing again: highlighted
  r.card.hass = mkPairHass(["idle", {}], ["playing", RADIO]);
  await flush();
  assert.deepEqual(stations(r).map((b) => b.classList.contains("active")), [false, false, false, true]);
});
