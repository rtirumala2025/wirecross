/** A single column for phones, where the side-by-side layout would be too small to read. */
import type { HardwareNodeType, SignalEdgeType } from "@/lib/types";

/** Vertical distance between device cards. */
export const STACK_ROW = 236;

/** Canvas height that shows `count` stacked devices at full size, clear of the controls. */
export const stackHeight = (count: number) => (count - 1) * STACK_ROW + 260;

/** Orders devices along the wires, so that connected devices end up next to each other. */
function chainOrder(nodes: HardwareNodeType[], edges: SignalEdgeType[]) {
  const links = new Map(nodes.map((n) => [n.id, [] as string[]]));
  for (const { source, target } of edges) {
    links.get(source)?.push(target);
    links.get(target)?.push(source);
  }
  const order: string[] = [];
  const visit = (id: string) => {
    if (order.includes(id)) return;
    order.push(id);
    links.get(id)?.forEach(visit);
  };
  // Start from an end of the chain.
  [...nodes].sort((a, b) => links.get(a.id)!.length - links.get(b.id)!.length).forEach((n) => visit(n.id));
  return order;
}

export function stack(nodes: HardwareNodeType[], edges: SignalEdgeType[]) {
  const order = chainOrder(nodes, edges);
  return {
    nodes: nodes.map((node) => ({ ...node, position: { x: 0, y: order.indexOf(node.id) * STACK_ROW } })),
    edges: edges.map((edge) => {
      const down = order.indexOf(edge.source) < order.indexOf(edge.target);
      return { ...edge, sourceHandle: down ? "bottom" : "up-out", targetHandle: down ? "top" : "up-in" };
    }),
  };
}
