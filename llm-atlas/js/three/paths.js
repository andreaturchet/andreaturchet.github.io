// Operator-level diagrams for blocks with an additional input or a parallel branch.
// Vertical coordinates give execution order. Connections are drawn between slab edges.
import { THREE, at, lab, line, mat, rbox } from './kit3.js';
import { MIX, COLORS as C } from '../data.js';

export function blockPath(group, picks, shortcut, m) {
  function slab(x, y, width, text, detail, color) {
    const part = at(rbox(width, .22, .62, color), x, y);
    group.add(part, at(lab(text), x, y + .16, .36));
    picks.push({ obj: part, info: { t: text, b: detail } });
  }
  function wire(points, color = C.proj) {
    group.add(line(points.map(([x, y]) => [x, y, 0]), color));
    const [x, y] = points.at(-1), [px, py] = points.at(-2);
    const head = new THREE.Mesh(new THREE.ConeGeometry(.08, .17, 10), mat(color));
    head.rotation.z = Math.atan2(py - y, px - x) + Math.PI / 2;
    group.add(at(head, x, y));
  }

  const main = -.9, side = 2.4, w = 2.6;
  if (shortcut) {
    slab(main, .55, w, 'Pair input', 'One shortcut layer contains two MLA and dense feed-forward sublayers.', C.embed);
    slab(main, 1.65, w, 'MLA 1 + residual', 'The first MLA reads a normalised input. Add its output to the incoming stream.', MIX.mla.color);
    slab(main, 2.8, w, 'RMSNorm', 'Both the first dense FFN and the shortcut router read this normalised vector.', C.proj);
    slab(main, 3.95, w, 'Dense FFN 1 + residual', 'Add the dense update to the stream leaving MLA 1.', C.ffn);
    slab(main, 5.05, w, 'MLA 2 + residual', 'The second MLA reads the updated stream after input normalisation.', MIX.mla.color);
    slab(main, 6.15, w, 'Dense FFN 2 + residual', 'The second pre-normalised dense FFN also runs for every token.', C.ffn);
    const f = m.arch.ffn.moe;
    slab(side, 4.35, 2.35, 'Shortcut MoE', `Route to ${f.active} of ${f.experts + f.identity} candidates: ${f.experts} learned FFNs and ${f.identity} identity experts.`, C.expertOn);
    slab(main, 7.25, w, 'Add shortcut output', 'Add the saved MoE output to the stream after the second dense update.', C.embed);
    const ys = [.55, 1.65, 2.8, 3.95, 5.05, 6.15, 7.25];
    ys.slice(1).forEach((y,i) => wire([[main, ys[i] + .12], [main, y - .18]]));
    wire([[main + w / 2, 2.8], [side, 2.8], [side, 4.16]], C.expertOn);
    wire([[side, 4.47], [side, 7.25], [main + w / 2 + .08, 7.25]], C.expertOn);
    return [
      { pts: [[main, .55, .36], [main, 2.8, .36], [main, 5.05, .36], [main, 7.25, .36]], n: 18, s: .08 },
      { pts: [[main + w / 2, 2.8, .12], [side, 2.8, .12], [side, 4.35, .36], [side, 7.25, .12], [main + w / 2, 7.25, .12]], n: 12, s: .09 },
    ];
  }

  slab(main, .55, w, 'Decoder input', 'Representation of the target token from the previous decoder block or embedding.', C.embed);
  const ops = [
    [1.7, 2.55, 'Masked self-attention', 'Queries, keys and values come from the decoder. The mask admits the current and earlier target positions.', MIX.mha.color],
    [3.85, 4.7, 'Cross-attention', 'Queries come from the decoder. Keys and values are projections of the final encoder output over the source sentence.', MIX.enc.color],
    [6.0, 6.85, 'Feed-forward', 'Two learned projections with ReLU between them transform each target position independently.', C.ffn],
  ];
  let previous = .55;
  for (const [y, normY, name, detail, color] of ops) {
    slab(main, y, w, name, detail, color);
    slab(main, normY, w, 'Add + LayerNorm', 'Add the sublayer input back to its output, then normalise the sum.', C.proj);
    wire([[main, previous + .12], [main, y - .18]]);
    wire([[main, y + .12], [main, normY - .18]]);
    wire([[main, previous + .25], [main - 1.65, previous + .25], [main - 1.65, normY], [main - w / 2 - .07, normY]]);
    previous = normY;
  }
  slab(side, 3.85, 2.45, 'Encoder memory', 'All six decoder blocks read the same encoded source. Each block learns its own key and value projections.', MIX.enc.color);
  wire([[side - 1.22, 3.85], [main + w / 2 + .08, 3.85]], MIX.enc.color);
  return [
    { pts: [[main, .55, .36], [main, 2.55, .36], [main, 4.7, .36], [main, 6.85, .36]], n: 18, s: .08 },
    { pts: [[side, 3.85, .36], [main + w / 2, 3.85, .2], [main, 4.7, .36]], n: 8, s: .12 },
  ];
}
