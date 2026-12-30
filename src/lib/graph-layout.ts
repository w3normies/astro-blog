import type { GraphNode } from './graph';

export interface GraphPoint { x: number; y: number }

type SimNode = Pick<GraphNode, 'id' | 'kind' | 'label'> & GraphPoint & { vx: number; vy: number };

// The SVG viewBox. Layout and label decluttering both work in these units.
export const GRAPH_WIDTH = 1000;
export const GRAPH_HEIGHT = 640;

/** Estimated width of an 11px label; conservative so decluttering leaves a gap. */
const labelWidth = (label: string) => label.length * 6.6 + 3;
const labelBox = (n: SimNode) => ({ x: n.x + 12, y: n.y - 9, w: labelWidth(n.label), h: 17 });
const markerBox = (n: SimNode, pad = 11) => ({ x: n.x - pad, y: n.y - pad, w: pad * 2, h: pad * 2 });
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Deterministic force layout of posts and tags, followed by a label pass that
 * separates tag labels from each other and from node markers. No randomness,
 * no timers: callers place the result once and draw.
 */
export function layoutGraph(nodes: Pick<GraphNode, 'id' | 'kind' | 'label'>[], links: { source: string; target: string }[]): Map<string, GraphPoint> {
  const cx = GRAPH_WIDTH / 2, cy = GRAPH_HEIGHT / 2;
  const sim: SimNode[] = nodes.map((n, i) => {
    const angle = i * 2.399963, radius = 24 * Math.sqrt(i);
    return { ...n, x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius, vx: 0, vy: 0 };
  });
  const byId = new Map(sim.map(n => [n.id, n]));
  const edges = links.flatMap(l => {
    const a = byId.get(l.source), b = byId.get(l.target);
    return a && b ? [{ a, b }] : [];
  });

  const ticks = 300;
  for (let tick = 0; tick < ticks; tick++) {
    const cooling = Math.max(0, 1 - tick / (ticks * 1.05));
    for (let i = 0; i < sim.length; i++) {
      const a = sim[i];
      for (let j = i + 1; j < sim.length; j++) {
        const b = sim[j], dx = a.x - b.x, dy = a.y - b.y;
        const d2 = Math.max(120, dx * dx + dy * dy), d = Math.sqrt(d2);
        const rep = 2200 / d2 * (a.kind === 'tag' && b.kind === 'tag' ? 2.5 : 1) * cooling / d;
        a.vx += dx * rep; a.vy += dy * rep;
        b.vx -= dx * rep; b.vy -= dy * rep;
      }
    }
    for (const { a, b } of edges) {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.max(1, Math.hypot(dx, dy));
      const f = (d - 90) * 0.02 * cooling / d;
      a.vx += dx * f; a.vy += dy * f;
      b.vx -= dx * f; b.vy -= dy * f;
    }
    for (const n of sim) {
      // Slightly wider than tall so the round-ish cluster uses the stage better.
      n.vx = (n.vx + (cx - n.x) * 0.001) * 0.8;
      n.vy = (n.vy + (cy - n.y) * 0.0022) * 0.8;
      n.x += n.vx; n.y += n.vy;
    }
  }

  const xs = sim.map(n => n.x), ys = sim.map(n => n.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  // 900x560 keeps a margin inside the 1000x640 viewBox for labels.
  const fit = Math.min(2.2, 900 / Math.max(1, maxX - minX), 560 / Math.max(1, maxY - minY));
  for (const n of sim) {
    n.x = cx + (n.x - (minX + maxX) / 2) * fit;
    n.y = cy + (n.y - (minY + maxY) / 2) * fit;
  }
  declutter(sim);
  return new Map(sim.map(n => [n.id, { x: n.x, y: n.y }]));
}

/** Nudge tag labels apart so none covers another label or a node marker. */
function declutter(nodes: SimNode[]): void {
  const tags = nodes.filter(n => n.kind === 'tag');
  const posts = nodes.filter(n => n.kind === 'post');
  for (let iter = 0; iter < 80; iter++) {
    let moved = false;
    for (let i = 0; i < tags.length; i++) {
      for (let j = i + 1; j < tags.length; j++) {
        const a = tags[i], b = tags[j], A = labelBox(a), B = labelBox(b);
        if (!overlaps(A, B)) continue;
        moved = true;
        const dx = (A.x + A.w / 2) - (B.x + B.w / 2), dy = a.y - b.y;
        const ox = (A.w + B.w) / 2 - Math.abs(dx), oy = (A.h + B.h) / 2 - Math.abs(dy);
        if (oy <= ox * 0.9) {
          const push = (oy / 2 + 0.5) * (dy >= 0 ? 1 : -1);
          a.y += push; b.y -= push;
        } else {
          const push = (ox / 2 + 0.5) * (dx >= 0 ? 1 : -1);
          a.x += push; b.x -= push;
        }
      }
    }
    for (const t of tags) {
      const box = labelBox(t);
      for (const p of posts) {
        if (!overlaps(box, markerBox(p))) continue;
        moved = true;
        const up = p.y - 11 - box.y, down = box.y + box.h - (p.y + 11);
        if (up <= down) t.y -= up + 1; else t.y += down + 1;
        box.y = t.y - 9;
      }
      // Other tag markers: slide the label sideways away from the marker.
      for (const other of tags) {
        if (other === t || !overlaps(box, markerBox(other))) continue;
        moved = true;
        t.y += (t.y >= other.y ? 1 : -1) * 2;
        box.y = t.y - 9;
      }
    }
    if (!moved) break;
  }
  for (const t of tags) {
    const box = labelBox(t);
    if (box.x + box.w > GRAPH_WIDTH - 6) t.x -= box.x + box.w - (GRAPH_WIDTH - 6);
    if (t.x - 9 < 6) t.x = 15;
    if (t.y < 14) t.y = 14;
    if (t.y > GRAPH_HEIGHT - 14) t.y = GRAPH_HEIGHT - 14;
  }
}
