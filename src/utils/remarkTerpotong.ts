/**
 * Turns the archive marker `[TERPOTONG]` into a small styled note.
 *
 * Archived posts keep this marker wherever the original capture is cut off.
 * The words around it are never touched; only the marker itself is replaced,
 * so readers see a discreet badge instead of a bare bracket in the prose.
 */

const MARKER = "[TERPOTONG]";

const BADGE =
  '<span class="cut-mark" title="The archived capture is cut off here; the missing words were not recovered">cut in source</span>';

interface Node {
  type: string;
  value?: string;
  children?: Node[];
}

function splitText(value: string): Node[] {
  const parts: Node[] = [];
  let rest = value;
  let index = rest.indexOf(MARKER);

  while (index !== -1) {
    if (index > 0) parts.push({ type: "text", value: rest.slice(0, index) });
    parts.push({ type: "html", value: BADGE });
    rest = rest.slice(index + MARKER.length);
    index = rest.indexOf(MARKER);
  }

  if (rest) parts.push({ type: "text", value: rest });
  return parts;
}

function walk(node: Node) {
  if (!Array.isArray(node.children)) return;

  const next: Node[] = [];
  for (const child of node.children) {
    if (child.type === "text" && typeof child.value === "string" && child.value.includes(MARKER)) {
      next.push(...splitText(child.value));
      continue;
    }
    walk(child);
    next.push(child);
  }
  node.children = next;
}

export default function remarkTerpotong() {
  return (tree: Node) => {
    walk(tree);
  };
}
