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
  type EdgeTypes,
  type Node,
  type NodeTypes,
  type OnNodeDrag,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { getActiveTourSteps, useVizStore } from '@/core/store';
import { getDefaultNodeSize } from '@/core/layout';
import { RegionNode } from './nodes/RegionNode';
import { ArchNode } from './nodes/ArchNode';
import { WireframeNode } from './nodes/WireframeNode';
import { PrimitiveNode } from './nodes/PrimitiveNode';
import { AnimatedFlowEdge } from './edges/AnimatedFlowEdge';

const nodeTypes: NodeTypes = {
  region: RegionNode,
  arch: ArchNode,
  wireframe: WireframeNode,
  primitive: PrimitiveNode,
};

const edgeTypes: EdgeTypes = {
  animatedFlow: AnimatedFlowEdge,
};

interface VizCanvasProps {
  readOnly?: boolean;
}

function VizCanvasInner({ readOnly = false }: VizCanvasProps) {
  const doc = useVizStore((s) => s.doc);
  const layout = useVizStore((s) => s.layout);
  const isLayingOut = useVizStore((s) => s.isLayingOut);
  const selectedId = useVizStore((s) => s.selectedId);
  const tourActive = useVizStore((s) => s.tourActive);
  const activeStepIndex = useVizStore((s) => s.activeStepIndex);
  const activeTourFlowId = useVizStore((s) => s.activeTourFlowId);
  const activeFlowIds = useVizStore((s) => s.activeFlowIds);
  const flowDisplayMode = useVizStore((s) => s.flowDisplayMode);
  const pinNodePosition = useVizStore((s) => s.pinNodePosition);
  const pinRegionPosition = useVizStore((s) => s.pinRegionPosition);
  const connectEdge = useVizStore((s) => s.connectEdge);
  const setSelectedId = useVizStore((s) => s.setSelectedId);
  const { fitView } = useReactFlow();

  const [flowNodes, setFlowNodes, onNodesChange] = useNodesState<Node>([]);
  const regionIdSet = useMemo(() => new Set(doc.regions.map((r) => r.id)), [doc.regions]);

  const activeTourSteps = useMemo(
    () => getActiveTourSteps(doc, activeTourFlowId),
    [doc, activeTourFlowId]
  );
  const activeStep = tourActive ? activeTourSteps[activeStepIndex] : undefined;
  const shouldDimTourOthers = Boolean(
    activeStep && (activeStep.effect === 'spotlight' || activeStep.effect === 'dim-others')
  );

  // Flow membership sets when one or more Flows are toggled on
  const isFilteringFlows = activeFlowIds.length > 0;
  const { flowNodeIds, flowRegionIds, flowEdgeIds } = useMemo(() => {
    const fNodes = new Set<string>();
    const fRegions = new Set<string>();
    const fEdges = new Set<string>();

    if (!isFilteringFlows) {
      return { flowNodeIds: fNodes, flowRegionIds: fRegions, flowEdgeIds: fEdges };
    }

    const activeSet = new Set(activeFlowIds);

    for (const node of doc.nodes) {
      if (node.flows?.some((f) => activeSet.has(f))) {
        fNodes.add(node.id);
        if (node.region) fRegions.add(node.region);
      }
    }

    for (const region of doc.regions) {
      if (region.flows?.some((f) => activeSet.has(f))) {
        fRegions.add(region.id);
      }
    }

    for (const edge of doc.edges) {
      const taggedMatch = edge.flows?.some((f) => activeSet.has(f));
      const implicitMatch =
        (!edge.flows || edge.flows.length === 0) &&
        fNodes.has(edge.from) &&
        fNodes.has(edge.to);
      if (taggedMatch || implicitMatch) {
        fEdges.add(edge.id);
      }
    }

    return { flowNodeIds: fNodes, flowRegionIds: fRegions, flowEdgeIds: fEdges };
  }, [isFilteringFlows, activeFlowIds, doc.nodes, doc.regions, doc.edges]);

  // Tour step focus sets
  const { focusedNodeIds, focusedRegionIds, highlightedEdgeIds } = useMemo(() => {
    const fNodes = new Set<string>();
    const fRegions = new Set<string>();
    const hEdges = new Set<string>(activeStep?.highlightEdges ?? []);

    if (activeStep) {
      for (const targetId of activeStep.target) {
        if (regionIdSet.has(targetId)) {
          fRegions.add(targetId);
          for (const n of doc.nodes) {
            if (n.region === targetId) fNodes.add(n.id);
          }
        } else {
          fNodes.add(targetId);
          const node = doc.nodes.find((n) => n.id === targetId);
          if (node?.region) fRegions.add(node.region);
        }
      }
    }

    return { focusedNodeIds: fNodes, focusedRegionIds: fRegions, highlightedEdgeIds: hEdges };
  }, [activeStep, doc.nodes, regionIdSet]);

  const computedFlowNodes: Node[] = useMemo(() => {
    const result: Node[] = [];

    // 1. Regions must precede child nodes in React Flow
    for (const region of doc.regions) {
      const inFlow = !isFilteringFlows || flowRegionIds.has(region.id);
      const hiddenByFlow = isFilteringFlows && flowDisplayMode === 'isolate' && !inFlow;
      const dimmedByFlow = isFilteringFlows && flowDisplayMode === 'dim-others' && !inFlow;
      const dimmedByTour = shouldDimTourOthers && !focusedRegionIds.has(region.id);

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
        hidden: hiddenByFlow,
        selected: !readOnly && selectedId === flowId,
        draggable: !readOnly && !tourActive,
        style: {
          width: box.width,
          height: box.height,
          opacity: dimmedByFlow || dimmedByTour ? 0.22 : 1,
          transition: 'opacity 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        },
        zIndex: 0,
        data: {
          region,
          hasCard: Boolean(doc.cards[region.id]),
        },
      });
    }

    // 2. Architecture, wireframe, and primitive nodes
    for (const node of doc.nodes) {
      const inFlow = !isFilteringFlows || flowNodeIds.has(node.id);
      const hiddenByFlow = isFilteringFlows && flowDisplayMode === 'isolate' && !inFlow;
      const dimmedByFlow = isFilteringFlows && flowDisplayMode === 'dim-others' && !inFlow;
      const dimmedByTour = shouldDimTourOthers && !focusedNodeIds.has(node.id);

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
        hidden: hiddenByFlow,
        selected: !readOnly && selectedId === node.id,
        draggable: !readOnly && !tourActive,
        style: {
          width: box.width,
          height: box.height,
          opacity: dimmedByFlow || dimmedByTour ? 0.22 : 1,
          transition: 'opacity 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        },
        zIndex: 10,
        data: {
          node,
          hasCard: Boolean(doc.cards[node.id]),
        },
      });
    }

    return result;
  }, [
    doc.regions,
    doc.nodes,
    doc.cards,
    layout,
    selectedId,
    regionIdSet,
    readOnly,
    tourActive,
    shouldDimTourOthers,
    focusedNodeIds,
    focusedRegionIds,
    isFilteringFlows,
    flowDisplayMode,
    flowNodeIds,
    flowRegionIds,
  ]);

  useEffect(() => {
    setFlowNodes(computedFlowNodes);
  }, [computedFlowNodes, setFlowNodes]);

  const flowEdges: Edge[] = useMemo(
    () =>
      doc.edges.map((edge) => {
        const inFlow = !isFilteringFlows || flowEdgeIds.has(edge.id);
        const hiddenByFlow = isFilteringFlows && flowDisplayMode === 'isolate' && !inFlow;
        const dimmedByFlow = isFilteringFlows && flowDisplayMode === 'dim-others' && !inFlow;

        const labelParts = [edge.label, edge.protocol].filter(Boolean);
        const highlighted = tourActive && highlightedEdgeIds.has(edge.id);
        const dimmed = dimmedByFlow || (shouldDimTourOthers && !highlighted);

        return {
          id: edge.id,
          source: edge.from,
          target: edge.to,
          type: 'animatedFlow',
          hidden: hiddenByFlow,
          zIndex: highlighted ? 25 : 20,
          data: {
            label: labelParts.length > 0 ? labelParts.join(' · ') : undefined,
            highlighted,
            dimmed,
            edgeAnimation: activeStep?.edgeAnimation ?? 'packet',
            lineStyle: edge.style,
          },
          markerEnd:
            edge.direction === 'none'
              ? undefined
              : {
                  type: MarkerType.ArrowClosed,
                  width: 15,
                  height: 15,
                  color: highlighted ? '#1D4ED8' : '#575652',
                },
        };
      }),
    [
      doc.edges,
      tourActive,
      highlightedEdgeIds,
      shouldDimTourOthers,
      activeStep?.edgeAnimation,
      isFilteringFlows,
      flowDisplayMode,
      flowEdgeIds,
    ]
  );

  // Camera controller: smoothly frame active tour step, isolated flow, or full graph
  useEffect(() => {
    if (isLayingOut) return;
    const hasBoxes =
      Object.keys(layout.nodes).length > 0 || Object.keys(layout.regions).length > 0;
    if (!hasBoxes) return;

    const timer = setTimeout(() => {
      if (tourActive && activeStep) {
        const nodesToFrame = activeStep.target.map((id) => ({
          id: regionIdSet.has(id) ? `region:${id}` : id,
        }));
        void fitView({
          nodes: nodesToFrame,
          padding: activeStep.padding ?? 0.28,
          duration: activeStep.transitionMs ?? 800,
        });
      } else if (isFilteringFlows && flowNodeIds.size > 0) {
        const nodesToFrame = Array.from(flowNodeIds).map((id) => ({ id }));
        void fitView({
          nodes: nodesToFrame,
          padding: 0.22,
          duration: 360,
        });
      } else {
        void fitView({ padding: 0.16, duration: 280 });
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [
    isLayingOut,
    doc.meta.title,
    tourActive,
    activeStep,
    isFilteringFlows,
    flowNodeIds,
    regionIdSet,
    fitView,
    layout,
  ]);

  const focusRequest = useVizStore((s) => s.focusRequest);

  useEffect(() => {
    if (!focusRequest || focusRequest.target.length === 0) return;
    const nodesToFrame = focusRequest.target.map((id) => ({
      id: regionIdSet.has(id) ? `region:${id}` : id,
    }));
    void fitView({
      nodes: nodesToFrame,
      padding: focusRequest.padding ?? 0.24,
      duration: focusRequest.transitionMs ?? 600,
    });
  }, [focusRequest, regionIdSet, fitView]);

  const handleNodeDragStop: OnNodeDrag<Node> = useCallback(
    (_event, node) => {
      if (readOnly || tourActive) return;
      const width = node.measured?.width;
      const height = node.measured?.height;
      if (node.id.startsWith('region:')) {
        const regionId = node.id.slice('region:'.length);
        pinRegionPosition(regionId, node.position.x, node.position.y, width, height);
      } else {
        pinNodePosition(node.id, node.position.x, node.position.y, width, height);
      }
    },
    [readOnly, tourActive, pinNodePosition, pinRegionPosition]
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      if (readOnly || tourActive) return;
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
    [readOnly, tourActive, connectEdge]
  );

  return (
    <div className="h-full w-full bg-paper">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onNodeDragStop={handleNodeDragStop}
        onConnect={handleConnect}
        onNodeClick={(_e, node) => {
          if (!readOnly && !tourActive) setSelectedId(node.id);
        }}
        onPaneClick={() => {
          if (!readOnly) setSelectedId(null);
        }}
        nodesConnectable={!readOnly && !tourActive}
        elementsSelectable={!readOnly && !tourActive}
        fitView
        fitViewOptions={{ padding: 0.16 }}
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
          position="top-left"
          showInteractive={false}
          className="!rounded-md !border !border-rule !bg-paper-card !shadow-xs"
        />
        {!tourActive && (
          <MiniMap
            pannable
            zoomable
            nodeColor={(n) => (n.type === 'region' ? '#E2DFD7' : '#1D4ED8')}
            maskColor="rgba(250, 249, 246, 0.72)"
            className="!rounded-md !border !border-rule !bg-paper-card !shadow-xs"
          />
        )}
      </ReactFlow>
    </div>
  );
}

export function VizCanvas({ readOnly = false }: VizCanvasProps) {
  return (
    <ReactFlowProvider>
      <VizCanvasInner readOnly={readOnly} />
    </ReactFlowProvider>
  );
}
