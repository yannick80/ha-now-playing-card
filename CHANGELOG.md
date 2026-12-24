# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow
[Semantic Versioning](https://semver.org/).

## Unreleased

## 1.7.1

### Fixed
- Tapping + several times could hit the end of the slider next to it and jump
  to 100 %. The slider now only reacts to dragging, starting from the current
  volume; tapping it does nothing.

## 1.7.0

### Added
- − and + for the volume, left and right of the slider: a tap changes it by
  `volume_step` (2 %, adjustable in the editor), holding repeats.

### Changed
- Play/pause/stop is much larger (84 × 64 px instead of 48 × 48 px), and all
  buttons use the full 64 px height of the bar. The card keeps its height; with
  radio stations the title takes one line.
- One background for the whole card: the cover reaches down behind the radio
  stations, which no longer sit on a darker strip. The progress line moved to
  the card's bottom edge.
- The mute button is gone. A player muted elsewhere shows a crossed-out
  speaker; changing the volume turns the sound back on.

## 1.6.1

### Fixed
- A radio station stayed highlighted after switching to AirPlay on the Sonos
  twin, because the Music Assistant player still held the paused station. A
  station is now only highlighted while the Music Assistant player is the one
  the card shows.

## 1.6.0

### Added
- One speaker, two players: a speaker that exists from its own integration
  (Sonos, Cast, …) and from Music Assistant is treated as one. The card finds
  the twin on the same device, by name or by entity ID (or takes `ma_entity`), shows the
  one that is playing and sends the controls to it. Radio started from the
  card can be stopped again, AirPlay on Sonos still shows and can be paused.
  Stations always start on the Music Assistant player.

### Changed
- A playing radio stream gets a stop button instead of pause.

## 1.5.0

### Changed
- Play/pause, previous and next moved from the cover to the bottom row, left
  of the volume slider. Play/pause is larger (48 px), the other buttons 40 px,
  so they are easier to hit on a wall display.
- Previous and next are hidden while a radio stream plays (Music Assistant
  radio URI, content type `radio`/`channel`, or one of the card's stations)
  and while nothing is playing.
- The volume in percent is shown inside the slider.
- The station row takes the cover's colour, a little darker, instead of a
  strip in the theme's card colour with a divider.

## 1.4.1

### Fixed
- Station logos no longer touch the edge of their tile: each logo sits
  complete, 2 px from the edge, on a blurred copy of itself that fills the
  tile in the logo's own colours. Transparent parts (e.g. the stripes above
  and below the hr3 logo) were shown white before.

## 1.4.0

### Changed
- The player · source line under the artist is gone.
- With radio stations, the cover area is lower (148 px) and the station row
  taller (98 px) with larger logos (46 px); the card stays four rows high.
- The background takes the cover's main colour instead of the colour of its
  left edge, so a station logo on a white ground gives its brand colour
  instead of grey. The colour is darkened for white text, the gradient into
  the cover is wider and softer, and the dark shade over the card is lighter.

## 1.3.0

### Added
- Optional row of radio stations from Music Assistant: the first four radio
  favourites (`stations: favorites`) or a list by name, with logo and name.
  Tapping a station sets `station_volume` and then starts it on the card's
  player. The row sits on its own background and makes the card four rows
  high. Editor: switch, volume slider and Music Assistant instance.

## 1.2.1

### Changed
- License: copyright holder written as full name.

## 1.2.0

### Changed
- The card is now three grid rows high (at least 182 px outside the sections
  grid) instead of following its content, so the dashboard no longer jumps
  when a title changes between one and two lines. The volume row stays at
  the bottom.

## 1.1.0

### Changed
- The cover is no longer stretched to the card's width and cropped. It sits on
  the right in full height; the rest of the card takes the colour of the
  cover's left edge, blended with a gradient, and changes with every track.

## 1.0.0
Initial release: cover as full-card background, title, artist and album,
play/pause, previous/next and power next to the title, a thin progress line,
mute and a large touch-friendly volume slider.
