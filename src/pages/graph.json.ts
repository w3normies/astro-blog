import { getSortedPosts } from '../lib/posts';
import { buildGraph } from '../lib/graph';

export const prerender = true;
export async function GET() {
  const posts = await getSortedPosts();
  return Response.json(buildGraph(posts.map(p => ({ ...p, isDraft: p.entry.data.isDraft }))));
}
