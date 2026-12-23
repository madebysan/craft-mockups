<p><img src="public/app-icon.png" width="128" height="128" alt="Craft Mockups app icon"></p>

<h1>Craft Mockups</h1>

<p>Create 3D device mockups in the browser.<br>
Drop in a screenshot or screen recording, choose a device, and export stills or video.</p>

<p>
  <img src="https://img.shields.io/badge/React-61dafb" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178c6" alt="TypeScript">
  <img src="https://img.shields.io/badge/Three.js-000000" alt="Three.js">
  <img src="https://img.shields.io/badge/Vite-646cff" alt="Vite">
</p>

<p><a href="https://craft.santiagoalonso.com">Try Craft Mockups live</a></p>

![Craft Mockups showing an iPhone turned slightly on a light grey background, with the device, camera, background and light controls on the right](docs/screenshot.png)

Craft Mockups puts your app or website on a 3D phone or laptop, for when you need a product shot and don't use a 3D tool. It opens with a scene already lit and framed, so you can add a screenshot and export.

- Drag a dot to turn the device, or press S to shuffle the camera, background and light.
- Export a PNG, JPEG or WebP, including App Store and social sizes.
- Record the camera moving, or play a screen recording on the device, and get a WebM video.

## How it works

In the Mockup tab you pick the device, camera angle, background and light. The finer settings, such as lens, blur, roll and shadow, are behind an Adjust button in each section. Undo covers every setting, and you can save four looks to reuse. The Export tab can also save all eight ready-made angles at once as a ZIP.

There's a command line version too. `npm run craft` renders stills, angle sets and smooth 4K video from the same scenes; see [docs/automation.md](docs/automation.md).

## Privacy

Screenshots and recordings stay in your browser; nothing is uploaded. The live site counts visits with [Vercel Web Analytics](https://vercel.com/docs/analytics) and loads its typeface from Google Fonts.

## Limits

It needs a window at least 768px wide. Video export is WebM and records at the size of your window. I check it in Chrome; other browsers may not record video.

## Install

Use it at [craft.santiagoalonso.com](https://craft.santiagoalonso.com), or run it locally with `npm install` and `npm run dev` (port 5173). It's React 19 and [Three.js](https://threejs.org) through [React Three Fiber](https://r3f.docs.pmnd.rs). If it saves you time, [buy me a coffee](https://buymeacoffee.com/madebysan).

---

[MIT](LICENSE), for the code only. Lighting is from [Poly Haven](https://polyhaven.com/hdris) (CC0), and device models are by their Sketchfab authors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Made by [santiagoalonso.com](https://santiagoalonso.com)
