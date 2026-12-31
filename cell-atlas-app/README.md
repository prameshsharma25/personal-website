# Cell Atlas source

This folder contains the source for the interactive Three.js cell viewer embedded by `/tools/cell-atlas`.

## Build and run

The app uses the site’s root `three` dependency and build pipeline. It does not keep a separate Vite app or package lockfile.

- `npm run build:cell-atlas` bundles the source into ignored `public/cell-atlas/` assets.
- `npm run dev` and `npm run build` run that bundle step automatically.
- The Next.js page at `pages/tools/cell-atlas.tsx` mounts the viewer directly through `components/CellAtlasViewer.tsx`. The generated HTML is also available as a standalone viewer.

Edit `src/main.js` for viewer behavior and `src/site.css` for site styling. The standalone entry is `src/bootstrap.js` with markup in `index.html`; the embedded markup lives in `components/CellAtlasViewer.tsx`. Do not edit generated files in `public/cell-atlas/`.

## Scope

The model is an educational schematic of a generalized animal cell. Organelle shapes, positions, and relative sizes are illustrative and are not to scale.
