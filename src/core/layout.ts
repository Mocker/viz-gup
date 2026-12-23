import type { ElkExtendedEdge, ElkNode } from 'elkjs';
import type { VizDocument, VizNode } from './schema';
import type { LayoutWorkerRequest, LayoutWorkerResponse } from './layout.worker';

export interface LayoutBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutResult {
  nodes: Record<string, LayoutBox>;
  regions: Record<string, LayoutBox>;
}

export function getDefaultNodeSize(node: VizNode): { width: number; height: number } {
  if (node.type === 'wireframe') {
    if (node.wireframeSpec?.preset === 'mobile') return { width: 170, height: 220 };
    return { width: 224, height: 152 };
  }
  if (node.type === 'primitive') {
    const kind = node.primitiveSpec?.kind ?? 'rect';
    if (kind === 'divider') return { width: 220, height: 28 };
    if (kind === 'sticky') return { width: 176, height: 108 };
    if (kind === 'text') return { width: 180, height: 52 };
    if (kind === 'diamond') return { width: 136, height: 136 };
    return { width: 168, height: 96 };
  }
  return { width: 204, height: 88 };
}

function buildElkGraph(doc: VizDocument): ElkNode {
  const direction = doc.meta.layout.direction ?? 'RIGHT';
  const regionMap = new Map<string, ElkNode>();

  for (const region of doc.regions) {
    regionMap.set(region.id, {
      id: `region:${region.id}`,
      layoutOptions: {
        'elk.padding': '[top=52,left=28,bottom=28,right=28]',
        'elk.spacing.nodeNode': '40',
        'elk.layered.spacing.nodeNodeBetweenLayers': '148',
      },
      children: [],
    });
  }

  const rootChildren: ElkNode[] = [];

  for (const region of doc.regions) {
    const elkRegion = regionMap.get(region.id);
    if (!elkRegion) continue;
    if (region.parentRegion && regionMap.has(region.parentRegion)) {
      regionMap.get(region.parentRegion)!.children!.push(elkRegion);
    } else {
      rootChildren.push(elkRegion);
    }
  }

  const nodeIdSet = new Set<string>();
  for (const node of doc.nodes) {
    nodeIdSet.add(node.id);
    const size = getDefaultNodeSize(node);
    const override = doc.layoutOverrides.nodes[node.id];
    const elkNode: ElkNode = {
      id: node.id,
      width: override?.width ?? size.width,
      height: override?.height ?? size.height,
    };

    if (node.region && regionMap.has(node.region)) {
      regionMap.get(node.region)!.children!.push(elkNode);
    } else {
      rootChildren.push(elkNode);
    }
  }

  // Ensure empty regions still get sensible dimensions
  for (const elkRegion of regionMap.values()) {
    if (!elkRegion.children || elkRegion.children.length === 0) {
      elkRegion.width = 240;
      elkRegion.height = 160;
    }
  }

  const edges: ElkExtendedEdge[] = doc.edges
    .filter((edge) => nodeIdSet.has(edge.from) && nodeIdSet.has(edge.to))
    .map((edge) => ({
      id: edge.id,
      sources: [edge.from],
      targets: [edge.to],
    }));

  return {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': direction,
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.spacing.nodeNode': '48',
      'elk.layered.spacing.nodeNodeBetweenLayers': '160',
      'elk.spacing.componentComponent': '56',
    },
    children: rootChildren,
    edges,
  };
}

function extractLayoutBoxes(elkGraph: ElkNode, doc: VizDocument): LayoutResult {
  const nodes: Record<string, LayoutBox> = {};
  const regions: Record<string, LayoutBox> = {};

  function walk(node: ElkNode) {
    if (node.id.startsWith('region:')) {
      const regionId = node.id.slice('region:'.length);
      const override = doc.layoutOverrides.regions[regionId];
      regions[regionId] = {
        x: override?.x ?? node.x ?? 0,
        y: override?.y ?? node.y ?? 0,
        width: override?.width ?? Math.max(node.width ?? 240, 220),
        height: override?.height ?? Math.max(node.height ?? 160, 140),
      };
    } else if (node.id !== 'root') {
      const override = doc.layoutOverrides.nodes[node.id];
      nodes[node.id] = {
        x: override?.x ?? node.x ?? 0,
        y: override?.y ?? node.y ?? 0,
        width: override?.width ?? node.width ?? 200,
        height: override?.height ?? node.height ?? 88,
      };
    }
    if (node.children) {
      for (const child of node.children) {
        walk(child);
      }
    }
  }

  walk(elkGraph);
  return { nodes, regions };
}

function fallbackLayout(doc: VizDocument): LayoutResult {
  const nodes: Record<string, LayoutBox> = {};
  const regions: Record<string, LayoutBox> = {};

  doc.regions.forEach((region, idx) => {
    const override = doc.layoutOverrides.regions[region.id];
    regions[region.id] = {
      x: override?.x ?? idx * 320,
      y: override?.y ?? 0,
      width: override?.width ?? 280,
      height: override?.height ?? 260,
    };
  });

  doc.nodes.forEach((node, idx) => {
    const size = getDefaultNodeSize(node);
    const override = doc.layoutOverrides.nodes[node.id];
    nodes[node.id] = {
      x: override?.x ?? (node.region ? 32 : (idx % 3) * 260),
      y: override?.y ?? (node.region ? 56 + idx * 108 : Math.floor(idx / 3) * 140),
      width: override?.width ?? size.width,
      height: override?.height ?? size.height,
    };
  });

  return { nodes, regions };
}

let sharedWorker: Worker | null = null;
let nextRequestId = 1;
const pendingRequests = new Map<
  number,
  { resolve: (graph: ElkNode) => void; reject: (err: Error) => void }
>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('./layout.worker.ts', import.meta.url), {
      type: 'module',
    });
    sharedWorker.onmessage = (event: MessageEvent<LayoutWorkerResponse>) => {
      const { requestId, graph, error } = event.data;
      const pending = pendingRequests.get(requestId);
      if (!pending) return;
      pendingRequests.delete(requestId);
      if (error || !graph) {
        pending.reject(new Error(error ?? 'Empty ELK layout result'));
      } else {
        pending.resolve(graph);
      }
    };
    sharedWorker.onerror = () => {
      for (const pending of pendingRequests.values()) {
        pending.reject(new Error('ELK layout worker error'));
      }
      pendingRequests.clear();
      sharedWorker?.terminate();
      sharedWorker = null;
    };
  }
  return sharedWorker;
}

export async function computeDocumentLayout(doc: VizDocument): Promise<LayoutResult> {
  const worker = getWorker();
  if (!worker) {
    return fallbackLayout(doc);
  }

  const elkGraph = buildElkGraph(doc);
  const requestId = nextRequestId++;

  try {
    const laidOut = await new Promise<ElkNode>((resolve, reject) => {
      pendingRequests.set(requestId, { resolve, reject });
      const payload: LayoutWorkerRequest = { requestId, graph: elkGraph };
      worker.postMessage(payload);
    });
    return extractLayoutBoxes(laidOut, doc);
  } catch {
    return fallbackLayout(doc);
  }
}
