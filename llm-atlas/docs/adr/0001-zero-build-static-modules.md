# Zero-build static ES modules with centralized importmap cache-busting

The atlas is hosted on GitHub Pages with no bundler or build step, importing native ES modules directly in the browser (with Three.js loaded from jsDelivr). To prevent stale caches and duplicate module execution after edits, all internal module version query parameters (`?v=...`) are centralized in `index.html`'s `<script type="importmap">` rather than scattered inline across individual JS `import` statements.

## Considered Options

- **Vite / esbuild bundler**: Would hash filenames automatically and eliminate manual `?v=` updates, but breaks the constraint that the site deploys directly from raw repository files on GitHub Pages without a build step.
- **Per-file inline `?v=` query strings**: Easy to add ad hoc, but already caused `panels.js` to be fetched and executed twice under conflicting version strings (`diagram.js` vs `figures.js`).

## Consequences

- Whenever JS files change before publishing, bumping the version token in `index.html`'s `importmap` (plus `atlas.css`, `main.js`, and the two JSON fetches in `data.js`) keeps every module instance singleton across the runtime.
