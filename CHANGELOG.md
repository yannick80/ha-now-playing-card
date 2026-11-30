# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versions follow
[Semantic Versioning](https://semver.org/).

## Unreleased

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
