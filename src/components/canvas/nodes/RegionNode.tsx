import { NodeResizer, type Node, type NodeProps } from '@xyflow/react';
import type { VizRegion } from '@/core/schema';

export type RegionFlowNodeData = {
  region: VizRegion;
  hasCard: boolean;
};

export type RegionFlowNode = Node<RegionFlowNodeData, 'region'>;

export function RegionNode({ data, selected }: NodeProps<RegionFlowNode>) {
  const accent = data.region.color ?? '#1D4ED8';
  const borderStyle = data.region.style === 'dashed' ? 'dashed' : 'solid';

  return (
    <div
      className="h-full w-full rounded-xl transition-shadow duration-150"
      style={{
        backgroundColor: `${accent}0D`,
        border: `1.5px ${borderStyle} ${selected ? '#1D4ED8' : `${accent}55`}`,
        boxShadow: selected ? '0 0 0 3px rgba(29, 78, 216, 0.14)' : 'none',
      }}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={200}
        minHeight={130}
        lineStyle={{ borderColor: '#1D4ED8' }}
        handleStyle={{
          width: 8,
          height: 8,
          borderRadius: 2,
          backgroundColor: '#FFFFFF',
          borderColor: '#1D4ED8',
        }}
      />
      <div className="flex items-center justify-between px-3.5 py-2.5">
        <span
          className="text-sm font-semibold tracking-tight"
          style={{ color: accent }}
        >
          {data.region.label}
        </span>
        {data.hasCard && (
          <span className="font-mono text-xs text-ink-muted">card</span>
        )}
      </div>
    </div>
  );
}
