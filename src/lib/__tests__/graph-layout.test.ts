import { describe, expect, it } from 'vitest';
import { buildGraph } from '../graph';
import { layoutGraph, GRAPH_HEIGHT, GRAPH_WIDTH } from '../graph-layout';

const post = (slug: string, tags: string[]) => ({
  slug, title: slug, url: `/posts/${slug}/`, category: 'Journal', dateText: '2020.01.01', tags,
});

const archive = buildGraph([
  post('a', ['JOURNAL', 'TAK BERKATEGORI', 'LOVE']),
  post('b', ['JOURNAL', 'TAK BERKATEGORI']),
  post('c', ['JOURNAL', 'REKOMENDASI']),
  post('d', ['JOURNAL']),
  post('e', ['REKOMENDASI', 'ANIME']),
  post('f', ['JEPANG', 'ANIME']),
  post('g', ['BUKU']),
  post('h', []),
]);

describe('archive graph layout', () => {
  it('is deterministic and settles every node inside the viewBox', () => {
    const first = layoutGraph(archive.nodes, archive.links);
    const second = layoutGraph(archive.nodes, archive.links);
    expect([...first.entries()]).toEqual([...second.entries()]);
    expect(first.size).toBe(archive.nodes.length);
    for (const { x, y } of first.values()) {
      expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(GRAPH_WIDTH);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(GRAPH_HEIGHT);
    }
  });

  it('keeps tag labels clear of each other', () => {
    const positions = layoutGraph(archive.nodes, archive.links);
    const boxes = archive.nodes.filter(n => n.kind === 'tag').map(n => {
      const p = positions.get(n.id)!;
      return { label: n.label, x: p.x + 12, y: p.y - 9, w: n.label.length * 6.6 + 3, h: 17 };
    });
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const clash = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(clash, `${a.label} overlaps ${b.label}`).toBe(false);
      }
    }
  });

  it('handles an empty graph and an isolated node', () => {
    expect(layoutGraph([], []).size).toBe(0);
    const lonely = layoutGraph([{ id: 'post:solo', kind: 'post', label: 'Solo' }], []);
    const p = lonely.get('post:solo')!;
    expect([p.x, p.y]).toEqual([GRAPH_WIDTH / 2, GRAPH_HEIGHT / 2]);
  });
});
