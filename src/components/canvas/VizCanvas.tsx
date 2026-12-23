import { useCallback, useEffect, useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeTypes,
  type OnNodeDrag,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { useVizStore } from '@/core/store';
import { getDefaultNodeSize } from '@/core/layout';
import { RegionNode } from './nodes/RegionNode';
import { ArchNode } from './nodes/ArchNode';
import { WireframeNode } from './nodes/WireframeNode';
import { PrimitiveNode } from './nodes/PrimitiveNode';

const nodeTypes: NodeTypes = {
  region: RegionNode,
  arch: ArchNode,
  wireframe: WireframeNode,
  primitive: PrimitiveNode,
};

function VizCanvasInner() {
  const doc = useVizStore((s) => s.doc);
  const layout = useVizStore((s) => s.layout);
  const selectedId = useVizStore((s) => s.selectedId);
  const pinNodePosition = useVizStore((s) => s.pinNodePosition);
  const pinRegionPosition = useVizStore((s) => s.pinRegionPosition);
  const connectEdge = useVizStore((s) => s.connectEdge);
  const setSelectedId = useVizStore((s) => s.setSelectedId);
  const { fitView } = useReactFlow();

  const [flowNodes, setFlowNodes, onNodesChange] = useNodesState<Node>([]);
  const regionIdSet = useMemo(() => new Set(doc.regions.map((r) => r.id)), [doc.regions]);

  const computedFlowNodes: Node[] = useMemo(() => {
    const result: Node[] = [];

    // 1. Regions must precede child nodes in React Flow
    for (const region of doc.regions) {
      const box = layout.regions[region.id] ?? { x: 0, y: 0, width: 260, height: 180 };
      const flowId = `region:${region.id}`;
      const parentRegionId =
        region.parentRegion && regionIdSet.has(region.parentRegion)
          ? `region:${region.parentRegion}`
          : undefined;

      result.push({
        id: flowId,
        type: 'region',
        position: { x: box.x, y: box.y },
        parentId: parentRegionId,
        selected: selectedId === flowId,
        style: { width: box.width, height: box.height },
        zIndex: 0,
        data: {
          region,
          hasCard: Boolean(doc.cards[region.id]),
        },
      });
    }

    // 2. Architecture, wireframe, and primitive nodes
    for (const node of doc.nodes) {
      const defaults = getDefaultNodeSize(node);
      const box = layout.nodes[node.id] ?? {
        x: 0,
        y: 0,
        width: defaults.width,
        height: defaults.height,
      };
      const parentId =
        node.region && regionIdSet.has(node.region)
          ? `region:${node.region}`
          : undefined;

      const reactFlowType =
        node.type === 'wireframe'
          ? 'wireframe'
          : node.type === 'primitive'
            ? 'primitive'
            : 'arch';

      result.push({
        id: node.id,
        type: reactFlowType,
        position: { x: box.x, y: box.y },
        parentId,
        extent: parentId ? 'parent' : undefined,
        selected: selectedId === node.id,
        style: { width: box.width, height: box.height },
        zIndex: 10,
        data: {
          node,
          hasCard: Boolean(doc.cards[node.id]),
        },
      });
    }

    return result;
  }, [doc.regions, doc.nodes, doc.cards, layout, selectedId, regionIdSet]);

  useEffect(() => {
    setFlowNodes(computedFlowNodes);
  }, [computedFlowNodes, setFlowNodes]);

  const flowEdges: Edge[] = useMemo(
    () =>
      doc.edges.map((edge) => {
        const labelParts = [edge.label, edge.protocol].filter(Boolean);
        return {
          id: edge.id,
          source: edge.from,
          target: edge.to,
          type: 'smoothstep',
          zIndex: 20,
          label: labelParts.length > 0 ? labelParts.join(' · ') : undefined,
          labelStyle: {
            fill: '#141413',
            fontSize: 11,
            fontFamily: 'JetBrains Mono, monospace',
          },
          labelBgStyle: {
            fill: '#FAF9F6',
            fillOpacity: 0.96,
            stroke: '#E2DFD7',
            strokeWidth: 1,
          },
          labelBgPadding: [5, 3] as [number, number],
          labelBgBorderRadius: 4,
          style: {
            stroke: '#575652',
            strokeWidth: 1.5,
            strokeDasharray:
              edge.style === 'dashed'
                ? '6 4'
                : edge.style === 'dotted'
                  ? '2 4'
                  : undefined,
          },
          markerEnd:
            edge.direction === 'none'
              ? undefined
              : {
                  type: MarkerType.ArrowClosed,
                  width: 15,
                  height: 15,
                  color: '#575652',
                },
        };
      }),
    [doc.edges]
  );

  const isLayingOut = useVizStore((s) => s.isLayingOut);

  // Fit view automatically once ELK layout finishes on initial load or template/auto-layout updates
  useEffect(() => {
    if (isLayingOut) return;
    const hasBoxes =
      Object.keys(layout.nodes).length > 0 || Object.keys(layout.regions).length > 0;
    if (!hasBoxes) return;
    const timer = setTimeout(() => {
      void fitView({ padding: 0.16, duration: 240 });
    }, 60);
    return () => clearTimeout(timer);
  }, [isLayingOut, doc.meta.title, fitView]);

  const handleNodeDragStop: OnNodeDrag<Node> = useCallback(
    (_event, node) => {
      const width = node.measured?.width;
      const height = node.measured?.height;
      if (node.id.startsWith('region:')) {
        const regionId = node.id.slice('region:'.length);
        pinRegionPosition(regionId, node.position.x, node.position.y, width, height);
      } else {
        pinNodePosition(node.id, node.position.x, node.position.y, width, height);
      }
    },
    [pinNodePosition, pinRegionPosition]
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      if (
        connection.source.startsWith('region:') ||
        connection.target.startsWith('region:')
      ) {
        return;
      }
      connectEdge({
        id: `e-${Date.now().toString(36)}`,
        from: connection.source,
        to: connection.target,
        direction: 'forward',
        style: 'solid',
      });
    },
    [connectEdge]
  );

  return (
    <div className="h-full w-full bg-paper">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        onNodeClick={(_e, node) => setSelectedId(node.id)}
        onPaneClick={() => setSelectedId(null)}
        fitView
        fitViewOptions={{ padding: 0.18 }}
        minZoom={0.2}
        maxZoom={2.5}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1.2}
          color="rgba(20, 20, 19, 0.16)"
        />
        <Controls
          showInteractive={false}
          className="!rounded-md !border !border-rule !bg-paper-card !shadow-xs"
        />
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => (n.type === 'region' ? '#E2DFD7' : '#1D4ED8')}
          maskColor="rgba(250, 249, 246, 0.72)"
          className="!rounded-md !border !border-rule !bg-paper-card !shadow-xs"
        />
      </ReactFlow>
    </div>
  );
}

export function VizCanvas() {
  return (
    <ReactFlowProvider>
      <VizCanvasInner />
    </ReactFlowProvider>
  );
}
