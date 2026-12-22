export interface GraphEdge {
  id: string;
  a: string;
  b: string;
  up: boolean;
}

export interface PathResult {
  reachable: boolean;
  nodes: string[];
  edges: string[]; // edge ids along the path
}

/** BFS shortest path (by hop count) over edges that are UP. Deterministic neighbour order. */
export function shortestPath(edges: GraphEdge[], from: string, to: string): PathResult {
  const adj = new Map<string, { n: string; e: string }[]>();
  for (const e of edges) {
    if (!e.up) continue;
    if (!adj.has(e.a)) adj.set(e.a, []);
    if (!adj.has(e.b)) adj.set(e.b, []);
    adj.get(e.a)!.push({ n: e.b, e: e.id });
    adj.get(e.b)!.push({ n: e.a, e: e.id });
  }
  const prev = new Map<string, { p: string; e: string } | null>();
  prev.set(from, null);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === to) break;
    for (const { n, e } of adj.get(cur) ?? []) {
      if (!prev.has(n)) {
        prev.set(n, { p: cur, e });
        queue.push(n);
      }
    }
  }
  if (!prev.has(to)) return { reachable: false, nodes: [], edges: [] };
  const nodes: string[] = [];
  const eids: string[] = [];
  let c: string = to;
  while (true) {
    nodes.unshift(c);
    const pr = prev.get(c);
    if (!pr) break;
    eids.unshift(pr.e);
    c = pr.p;
  }
  return { reachable: true, nodes, edges: eids };
}
