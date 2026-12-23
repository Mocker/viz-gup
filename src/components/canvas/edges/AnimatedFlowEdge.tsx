import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';

export type AnimatedFlowEdgeData = {
  label?: string;
  highlighted?: boolean;
  dimmed?: boolean;
  edgeAnimation?: 'none' | 'packet' | 'pulse' | 'dash-flow';
  lineStyle?: 'solid' | 'dashed' | 'dotted';
};

export type AnimatedFlowEdgeType = Edge<AnimatedFlowEdgeData, 'animatedFlow'>;

export function AnimatedFlowEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  data,
}: EdgeProps<AnimatedFlowEdgeType>) {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 10,
  });

  const highlighted = Boolean(data?.highlighted);
  const dimmed = Boolean(data?.dimmed);
  const animation = data?.edgeAnimation ?? 'packet';
  const lineStyle = data?.lineStyle ?? 'solid';

  const strokeColor = highlighted ? '#1D4ED8' : '#575652';
  const strokeWidth = highlighted ? 2.4 : 1.5;
  const strokeDasharray =
    highlighted && animation === 'dash-flow'
      ? '6 6'
      : lineStyle === 'dashed'
        ? '6 4'
        : lineStyle === 'dotted'
          ? '2 4'
          : undefined;

  return (
    <g
      style={{
        opacity: dimmed ? 0.2 : 1,
        transition: 'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      {/* Subtle glow underlay when highlighted with pulse */}
      {highlighted && animation === 'pulse' && (
        <path
          d={edgePath}
          fill="none"
          stroke="#1D4ED8"
          strokeWidth={7}
          strokeOpacity={0.18}
        />
      )}

      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        className={highlighted && animation === 'dash-flow' ? 'edge-flow' : undefined}
        style={{
          stroke: strokeColor,
          strokeWidth,
          strokeDasharray,
        }}
      />

      {/* Traveling data packet orb along SVG path */}
      {highlighted && animation === 'packet' && (
        <circle r={4.5} fill="#1D4ED8" stroke="#FFFFFF" strokeWidth={1.5}>
          <animateMotion dur="1.5s" repeatCount="indefinite" path={edgePath} />
        </circle>
      )}

      {data?.label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'none',
              zIndex: 30,
              opacity: dimmed ? 0.25 : 1,
              transition: 'opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className={
              highlighted
                ? 'rounded border border-cobalt bg-[#EFF4FF] px-1.5 py-0.5 font-mono text-[11px] font-medium text-cobalt shadow-xs'
                : 'rounded border border-rule bg-[#FAF9F6] px-1.5 py-0.5 font-mono text-[11px] text-ink'
            }
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </g>
  );
}
