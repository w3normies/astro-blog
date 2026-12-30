import { filterGraph, type GraphData, type GraphNode } from '../lib/graph';
import { layoutGraph, type GraphPoint } from '../lib/graph-layout';
import { UI } from '../config/ui';

type Positioned = GraphNode & GraphPoint;
const NS = 'http://www.w3.org/2000/svg';
let dispose: (() => void) | undefined;
export function destroyGraph() { dispose?.(); dispose = undefined; }

export async function initGraph() {
  destroyGraph();
  const root = document.querySelector<HTMLElement>('[data-graph]');
  if (!root) return;
  const controller = new AbortController();
  dispose = () => controller.abort();
  const { signal } = controller;
  const svg = root.querySelector<SVGSVGElement>('[data-graph-svg]')!;
  const world = root.querySelector<SVGGElement>('[data-graph-world]')!;
  const status = root.querySelector<HTMLElement>('[data-graph-status]')!;
  const search = root.querySelector<HTMLInputElement>('[data-graph-search]')!;
  const category = root.querySelector<HTMLSelectElement>('[data-graph-category]')!;
  const years = root.querySelector<HTMLInputElement>('[data-graph-years]')!;
  const title = root.querySelector<HTMLElement>('[data-graph-title]')!;
  const detail = root.querySelector<HTMLElement>('[data-graph-detail]')!;
  const open = root.querySelector<HTMLAnchorElement>('[data-graph-open]')!;
  const t = UI.graph;
  let data: GraphData;
  try {
    const response = await fetch('/graph.json', { signal });
    if (!response.ok) throw new Error('Graph request failed');
    data = await response.json();
    if (signal.aborted) return;
  } catch {
    if (!signal.aborted) status.textContent = t.error;
    return;
  }
  let nodes: Positioned[] = [];
  let links: { source: Positioned; target: Positioned; el: SVGLineElement }[] = [];
  let elements = new Map<string, SVGGElement>();
  let scale = 1, panX = 0, panY = 0;
  let suppressClick = false;
  let drag: { id: number; node?: Positioned; x: number; y: number; moved: boolean } | undefined;
  const element = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}) => {
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
    return el;
  };
  const view = () => world.setAttribute('transform', `translate(${panX} ${panY}) scale(${scale})`);
  const reset = () => { scale = 1; panX = panY = 0; view(); };
  const draw = () => {
    nodes.forEach(n => elements.get(n.id)?.setAttribute('transform', `translate(${n.x} ${n.y})`));
    links.forEach(l => {
      l.el.setAttribute('x1', String(l.source.x)); l.el.setAttribute('y1', String(l.source.y));
      l.el.setAttribute('x2', String(l.target.x)); l.el.setAttribute('y2', String(l.target.y));
    });
  };
  const select = (node?: Positioned) => {
    const related = new Set(node ? [node.id] : []);
    links.forEach(l => {
      if (l.source.id === node?.id) related.add(l.target.id);
      if (l.target.id === node?.id) related.add(l.source.id);
    });
    elements.forEach((el, id) => {
      el.classList.toggle('is-dim', !!node && !related.has(id));
      el.toggleAttribute('data-selected', id === node?.id);
      el.setAttribute('aria-pressed', String(id === node?.id));
    });
    links.forEach(l => l.el.classList.toggle('is-dim', !!node && l.source.id !== node.id && l.target.id !== node.id));
    title.textContent = node?.label ?? t.selectNode;
    detail.textContent = !node ? t.selectionHelp : node.kind === 'post'
      ? `${node.category} · ${node.date}`
      : t.connections(links.filter(l => l.target.id === node.id).length);
    open.hidden = !node?.url;
    if (node?.url) open.href = node.url; else open.removeAttribute('href');
  };
  const render = () => {
    const filtered = filterGraph(data, search.value, category.value, years.checked);
    const positions = layoutGraph(filtered.nodes, filtered.links);
    nodes = filtered.nodes.map(n => ({ ...n, ...positions.get(n.id)! }));
    const byId = new Map(nodes.map(n => [n.id, n]));
    world.replaceChildren(); elements = new Map();
    links = filtered.links.map(l => {
      const el = element('line', { class: 'graph-edge' });
      world.append(el);
      return { source: byId.get(l.source)!, target: byId.get(l.target)!, el };
    });
    nodes.forEach(n => {
      const el = element('g', { class: 'graph-node', 'data-id': n.id, 'data-kind': n.kind, tabindex: '0', role: 'button', 'aria-label': `${n.kind === 'post' ? t.post : t.tag}: ${n.label}` });
      el.append(n.kind === 'post' ? element('circle', { r: '7' }) : element('rect', { x: '-9', y: '-9', width: '18', height: '18', rx: '4' }));
      const hit = element('circle', { r: '17', style: 'fill:transparent;stroke:none' });
      el.append(hit);
      const label = element('text', { x: '14', y: '4' }); label.textContent = n.label; el.append(label);
      const tooltip = element('title'); tooltip.textContent = n.label; el.append(tooltip);
      world.append(el); elements.set(n.id, el);
    });
    const postCount = nodes.filter(n => n.kind === 'post').length;
    status.textContent = postCount ? t.counts(postCount, nodes.length - postCount) : t.empty;
    select(); reset(); draw();
  };
  const point = (event: PointerEvent) => {
    const matrix = svg.getScreenCTM();
    return matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : new DOMPoint();
  };
  svg.addEventListener('pointerdown', event => {
    if (event.button !== 0 || drag) return;
    const p = point(event), id = (event.target as Element).closest('[data-id]')?.getAttribute('data-id');
    suppressClick = false;
    drag = { id: event.pointerId, node: nodes.find(n => n.id === id), x: p.x, y: p.y, moved: false };
    svg.setPointerCapture(event.pointerId);
  }, { signal });
  svg.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const p = point(event), dx = p.x - drag.x, dy = p.y - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    if (drag.node) { drag.node.x += dx / scale; drag.node.y += dy / scale; draw(); }
    else { panX += dx; panY += dy; view(); }
    drag.x = p.x; drag.y = p.y;
  }, { signal });
  svg.addEventListener('pointerup', event => {
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.moved) select(drag.node);
    suppressClick = drag.moved;
    drag = undefined;
    if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
  }, { signal });
  svg.addEventListener('pointercancel', () => { drag = undefined; }, { signal });
  // Assistive technologies can activate a button with click alone, without pointer events.
  svg.addEventListener('click', event => {
    if (suppressClick) { suppressClick = false; return; }
    const id = (event.target as Element).closest('[data-id]')?.getAttribute('data-id');
    if (id) select(nodes.find(n => n.id === id));
  }, { signal });
  svg.addEventListener('keydown', event => {
    if (event.key === 'Escape') select();
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const id = (event.target as Element).closest('[data-id]')?.getAttribute('data-id');
    if (id) { event.preventDefault(); select(nodes.find(n => n.id === id)); }
  }, { signal });
  root.querySelectorAll<HTMLElement>('[data-graph-zoom]').forEach(button => button.addEventListener('click', () => {
    const next = Math.max(.5, Math.min(4, scale * (button.dataset.graphZoom === 'in' ? 1.25 : .8)));
    panX = 500 - (500 - panX) * next / scale;
    panY = 320 - (320 - panY) * next / scale;
    scale = next; view();
  }, { signal }));
  root.querySelector('[data-graph-reset]')!.addEventListener('click', reset, { signal });
  search.addEventListener('input', render, { signal });
  category.addEventListener('change', render, { signal });
  years.addEventListener('change', render, { signal });
  render();
}
