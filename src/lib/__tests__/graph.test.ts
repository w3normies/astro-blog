import { describe, expect, it } from 'vitest';
import { buildGraph, filterGraph } from '../graph';

const post = (slug: string, tags: string[], extra = {}) => ({
  slug, title: slug, url: `/posts/${slug}/`, category: 'Journal', dateText: '2020.01.01', tags, ...extra,
});

describe('archive graph', () => {
  it('excludes drafts and their private tags and deduplicates membership', () => {
    const graph = buildGraph([post('published', [' BOOK ', 'BOOK', '', '2020']), post('draft', ['private'], { isDraft: true })]);
    expect(graph.nodes.map(n => n.id)).toEqual(['post:published', 'tag:BOOK', 'tag:2020']);
    expect(graph.links).toHaveLength(2);
    expect(graph.nodes.find(n => n.id === 'tag:2020')?.yearTag).toBe(true);
  });
  it('preserves isolated posts and exact original URLs and tag labels', () => {
    const graph = buildGraph([post('nested/post', []), post('tag:BOOK', ['<Book>'])]);
    expect(graph.nodes.find(n => n.id === 'post:nested/post')?.url).toBe('/posts/nested/post/');
    expect(graph.nodes.find(n => n.id === 'tag:<Book>')?.label).toBe('<Book>');
    expect(graph.nodes).toHaveLength(3);
  });
  it('filters by title or tag, intersects category, and removes unused tags', () => {
    const graph = buildGraph([post('first', ['BOOK', '2020']), post('second', ['BOOK'], { category: 'Other' }), post('isolated', [])]);
    const filtered = filterGraph(graph, 'book', 'Journal', false);
    expect(filtered.nodes.map(n => n.id)).toEqual(['post:first', 'tag:BOOK']);
    expect(filtered.links).toEqual([{ source: 'post:first', target: 'tag:BOOK' }]);
    expect(filterGraph(graph, 'ISOLATED', '', false).nodes.map(n => n.id)).toEqual(['post:isolated']);
    expect(filterGraph(graph, 'missing', '', true)).toEqual({ nodes: [], links: [] });
  });
  it('toggles year edges without losing articles or leaving dangling edges', () => {
    const graph = buildGraph([post('year-only', ['2020']), post('both', ['BOOK', '2020'])]);
    for (const years of [true, false]) {
      const filtered = filterGraph(graph, '', '', years);
      const ids = new Set(filtered.nodes.map(n => n.id));
      expect(filtered.nodes.filter(n => n.kind === 'post')).toHaveLength(2);
      expect(filtered.links.every(l => ids.has(l.source) && ids.has(l.target))).toBe(true);
      expect(ids.has('tag:2020')).toBe(years);
    }
  });
});
