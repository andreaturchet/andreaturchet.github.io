# Single declarative arch schema driving both 2D SVG and 3D Three.js views

Every model's structural layout, layer counts, KV cache math, 2D SVG architecture diagram, and 3D WebGL views (tower, exploded block, running field) are derived from one declarative `arch` specification in `data/models.json`. Custom prose step lists (`mixers.<k>.steps`) are allowed only as an escape hatch for novel mixer internals that lack a dedicated schematic panel yet, while standard structural traits (residuals, norms, MoE routing, loops, drafters) must stay first-class schema fields rendered in both 2D and 3D.

## Considered Options

- **Hand-authored static SVG/images per model**: Gives unrestricted visual freedom per paper, but makes 44+ models impossible to keep mathematically consistent across comparison tables, KV scales, and 3D views.
- **Purely generic `steps` boxes for all mixers**: Minimizes renderer code, but loses the visual distinction between attention projections, latent bottlenecks, compressed memory blocks, and recurrent state matrices.

## Consequences

- Adding a new architectural primitive (such as `expertNorm`, `learned blend`, or `geodesic` updates) requires updating both `js/two/` and `js/three/` together so 2D and 3D never diverge on the same model.
