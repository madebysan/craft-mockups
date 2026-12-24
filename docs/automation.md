# Automation

`npm run craft` renders mockups from the command line, so you (or an agent such as Claude Code) can capture a page, render a set of stills and a camera-glide video without opening the editor. It runs the real app in a hidden Chromium window, because the 3D scene needs a browser, and drives it through the `window.craft` commands in [src/automation.ts](../src/automation.ts). Those commands only exist when the page URL has `?automation`.

## Recipe: mockups from a URL or an image

1. **Pick the device.** A desktop site or web app goes on `macbook-air-15`; a mobile app or mobile site on a phone (`iphone-17-pro`, or `galaxy-s26-ultra` / `galaxy-s25-ultra` / `nothing-phone` for Android, judged from the status bar, navigation bar and fonts); a tablet layout on `ipad-pro-13`; a watch face on `apple-watch-ultra-2`. A desktop product given by URL gets a laptop set and a phone set.
2. **Get the screen image.** For a URL, capture it at the device's exact screen size. For an image, use it as it is; it should match the device's screen shape (`catalog` lists each screen size).
3. **Render the stills.** `--shots auto` picks the angle set for the device: 15 to 20 angles, one PNG each, plus `contact-sheet.jpg`. Look at the contact sheet before sharing.
4. **Render the video.** The camera glides through the set's `video` angles, or the ones you name with `--through`.

```bash
npm run craft -- capture https://stripe.com --device macbook-air-15 --out exports/stripe
npm run craft -- render --input "exports/stripe/stripe.com - macbook-air-15.png" --device macbook-air-15 --shots auto --name stripe --out exports/stripe
npm run craft -- video --input "exports/stripe/stripe.com - macbook-air-15.png" --device macbook-air-15 --shots auto --name stripe --out exports/stripe
```

Timing on an M5 Pro: 18 stills at 3840x2160 take under 10 seconds; a 12-second 4K 60 fps video takes about 50 seconds.

## Commands

- `capture <url> --device <id>` screenshots a page at that device's screen size (phones with mobile emulation at 3x, the rest at 2x). `--wait` lengthens the settle time for slow pages. Logged-in or password-protected pages aren't supported.
- `render --shots <set>` renders every angle of a set as `<name> - <angle>.png`. `--only "hero,flat full"` picks angles; `--size` (default 3840x2160) and `--format` (png, jpeg, webp) set the output.
- `video --shots <set>` renders a glide as `<name> - <set> glide.mp4`, H.264. `--through "macro top,hero,flat full"` sets the path, `--seconds` (default 12), `--fps` (default 60), `--size` (default 3840x2160; square and portrait work too). Rendered frame by frame, so it's smooth regardless of machine speed, and needs ffmpeg.
- `render` without `--shots` uses the editor's own export: one file per input and setup, named `<name or input>-<setup file name>`. `--angles` exports a ZIP of the eight editor angles A to H. A screen recording must be the only input and exports as WebM, recorded in real time.
- `from-ultramock <project.json> --out set.json` turns an Ultramock project (the `get_project` result from the `ultramock-api` MCP, saved to a file) into a Craft angle set with the same shots, look and video timeline, and lists what Craft can't reproduce. A repeated scene name gets a number, so every shot stays separate. Render it with `--shots set.json`; `video` replays its timeline, cuts included.
- `compare --ultramock <folder> --craft <folder> --out <folder>` pairs stills by the shot name after the last " - " into `stills-side-by-side.jpg`, and the first video in each folder into `side-by-side.mp4` and `video-frames.jpg`.
- `catalog` prints every device with its screen size and colours, camera angle, canvas size, lighting environment, gradient, built-in background and setup key as JSON.
- `setup` prints the full setup that results from the defaults, a `--setup` file and `--set` overrides. `--out` saves it.

`--device <id>` is short for `--set deviceId=<id>`. The tool starts its own Vite server unless you pass `--url` (a running `npm run dev`, or the live site once it includes this code). Progress goes to stderr and a JSON list of written files goes to stdout. Existing files are never overwritten; a number is added instead, and the list shows the name actually used. A screenshot, background or recording the browser can't open stops the run with an error before anything is exported. A recording that opens but is cut short still exports, so check it first.

## Angle sets

[scripts/shots](../scripts/shots) holds `phone`, `tablet`, `laptop` and `watch`. `--shots auto` picks by device; `--shots path/to/set.json` uses your own. A set has a base look (`setup`), the angles (`shots`) and a default glide path (`video`):

```json
{ "name": "macro top", "size": 2.6, "rotateH": 22, "rotateV": 16, "roll": -10, "panY": 0.3, "fov": 22, "blur": 4, "focusRange": 0.15 }
```

- Angles are relative to the device, so one list works for every model of a kind. `size` is how much of the frame height the device's longest side fills (above 1 crops in). `panX`/`panY` aim the camera, in device lengths from its centre. `rotateH`, `rotateV` and `roll` are degrees, as in the editor.
- `tiltX`, `tiltY` and `tiltZ` tilt the device itself, the way Ultramock does, instead of orbiting the camera; when any is set, `rotateH`, `rotateV` and `roll` are ignored and pan slides across the frame. Converted Ultramock sets use these.
- `fov` is the field of view. Low values (20 to 26) give the flat, close-up product look.
- `blur` turns on real depth of field (0 is sharp, 2 to 4 is a strong close-up blur), set for a 1080-pixel-tall frame and scaled to the output size. The camera focuses where its aim line meets the device, or at `focusX`/`focusY`; `focusRange` is how much depth stays sharp.
- `--setup` and `--set` override the set's look (background, lighting, device), not its camera.

The editor preview, the editor's exports and `npm run craft` all draw through one renderer (`src/render/finish.ts`): real depth of field, Neutral tone mapping, bloom, tilt shift and sharpen, with the background, vignette and grain painted around the device. What the editor shows is what exports.

## Setup files

A setup is a JSON object with any of the keys from `catalog`'s `setupKeys`. Missing keys keep their defaults, which are the editor's welcome scene (light grey, Studio light, full screen glow, satin frame, turned 28° through a 24° lens). Settings copied in the editor (Saved looks > Copy) are valid setup files, and `setup --out` writes one with every key.

```json
{
  "deviceId": "galaxy-s25-ultra",
  "cameraPreset": null,
  "cameraZoom": 8,
  "cameraRotateH": 25,
  "cameraRotateV": 18,
  "cameraFov": 24,
  "backgroundType": "solid",
  "backgroundColor": "#f2f2f2",
  "envPreset": "studio",
  "screenGlow": 0.5,
  "canvasSize": "twitter",
  "exportFormat": "jpeg"
}
```

- `cameraPreset` picks one of the editor angles A to H (`"a"` to `"h"`). Set it to `null` to use the camera values instead.
- `screenGlow` (0 to 2) lights the screen from within. At 1 and above the screen shows only the screenshot's own pixels, with no glare, highlight or tint from the lights (the angle sets use 1); below 1 it blends back toward the lit look; above 1 it gets brighter.
- `frameFinish` (`polished`, `satin`, `matte`) softens reflections on the device's metal parts. Polished keeps each model's own finish; the angle sets use satin, and converted Ultramock Pixel shots use matte.
- `sharpen`, `bloom`, `vignette`, `grain` (0 to 1, sharpen up to about 1.5) are the editor's Effects list; `mutedEffects` lists hidden ones. `blurMode` (`none`, `lens`, `tiltShift`) with `blurStrength`, `blurFocusRange`, `blurFocusMode` (`auto`, `click`) and `blurFocus`, or `tiltShift`, `tiltShiftPosition` (−0.5 to 0.5) and `tiltShiftAngle` (degrees), is the editor's Blur section. Matched against Ultramock: its Sharpen 0.34 ≈ `sharpen` 1, and its Vignette, Grain and Bloom map one to one. An angle-set shot's own `blur` replaces the editor's lens blur.
- `canvasSize` `"free"` exports the browser size (`--viewport`, default 1440x900) times `exportMultiplier`; the others are fixed sizes.
- `backgroundImageUrl` takes one of the built-in backgrounds' URLs. For your own image, pass `--background <file>`.
- Unknown keys and invalid values stop the run with a list of what is wrong.

## Limits

- The glide video works from screenshots only; a screen recording on the device needs the editor's real-time export.
- The editor's own video export records the canvas at the browser size and ignores `canvasSize`.
- The "all screenshots × all styles" export is not offered: its angle names no longer match the camera presets.
