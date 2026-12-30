import type { Post } from './posts-core';

export interface GraphNode {
  id: string;
  kind: 'post' | 'tag';
  label: string;
  url?: string;
  category?: string;
  date?: string;
  yearTag?: boolean;
}
export interface GraphData {
  nodes: GraphNode[];
  links: { source: string; target: string }[];
}

/** Edges represent explicit tag membership, never inferred article backlinks. */
export function buildGraph(posts: (Pick<Post, 'slug' | 'url' | 'title' | 'category' | 'dateText' | 'tags'> & { isDraft?: boolean })[]): GraphData {
  const nodes: GraphNode[] = [];
  const links: GraphData['links'] = [];
  const tags = new Map<string, GraphNode>();
  for (const post of posts) {
    if (post.isDraft) continue;
    const id = `post:${post.slug}`;
    nodes.push({ id, kind: 'post', label: post.title, url: post.url, category: post.category, date: post.dateText });
    for (const tag of new Set(post.tags.map(t => t.trim()).filter(Boolean))) {
      const target = `tag:${tag}`;
      tags.set(target, { id: target, kind: 'tag', label: tag, yearTag: /^\d{4}$/.test(tag) });
      links.push({ source: id, target });
    }
  }
  return { nodes: [...nodes, ...tags.values()], links };
}

export function filterGraph(data: GraphData, query: string, category: string, years: boolean): GraphData {
  const q = query.trim().toLocaleLowerCase();
  const tags = new Map(data.nodes.filter(n => n.kind === 'tag').map(n => [n.id, n]));
  const matches = new Set(data.links.filter(l => tags.get(l.target)?.label.toLocaleLowerCase().includes(q)).map(l => l.source));
  const posts = data.nodes.filter(n => n.kind === 'post' && (!category || n.category === category) &&
    (!q || n.label.toLocaleLowerCase().includes(q) || matches.has(n.id)));
  const ids = new Set(posts.map(n => n.id));
  const links = data.links.filter(l => ids.has(l.source) && (years || !tags.get(l.target)?.yearTag));
  const usedTags = new Set(links.map(l => l.target));
  return { nodes: [...posts, ...data.nodes.filter(n => usedTags.has(n.id))], links };
}
