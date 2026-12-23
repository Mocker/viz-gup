import { Handle, NodeResizer, Position, type Node, type NodeProps } from '@xyflow/react';
import type { VizNode } from '@/core/schema';

export type PrimitiveFlowNodeData = {
  node: VizNode;
  hasCard: boolean;
};

export type PrimitiveFlowNode = Node<PrimitiveFlowNodeData, 'primitive'>;

export function PrimitiveNode({ data, selected }: NodeProps<PrimitiveFlowNode>) {
  const { node } = data;
  const spec = node.primitiveSpec ?? { kind: 'rect' };
  const kind = spec.kind;
  const strokeStyle = spec.strokeStyle ?? 'solid';

  const resizer = (
    <NodeResizer
      isVisible={selected}
      minWidth={80}
      minHeight={28}
      lineStyle={{ borderColor: '#1D4ED8' }}
      handleStyle={{
        width: 8,
        height: 8,
        borderRadius: 2,
        backgroundColor: '#FFFFFF',
        borderColor: '#1D4ED8',
      }}
    />
  );

  if (kind === 'divider') {
    return (
      <div className="flex h-full w-full items-center px-1">
        {resizer}
        <div
          className="w-full"
          style={{
            borderTop: `1.5px ${strokeStyle} ${selected ? '#1D4ED8' : (spec.stroke ?? '#C9C4B8')}`,
          }}
        />
      </div>
    );
  }

  if (kind === 'text') {
    return (
      <div
        className={
          selected
            ? 'flex h-full w-full items-center rounded border border-cobalt px-2 py-1'
            : 'flex h-full w-full items-center px-2 py-1'
        }
      >
        {resizer}
        <p className="w-full text-sm font-medium text-ink" style={{ textAlign: spec.align ?? 'left' }}>
          {node.label}
        </p>
      </div>
    );
  }

  const shapeRadius =
    kind === 'ellipse'
      ? '9999px'
      : kind === 'rounded'
        ? '12px'
        : kind === 'sticky'
          ? '4px'
          : '2px';

  const bgFill =
    spec.fill ??
    (kind === 'sticky' ? '#FEF3C7' : '#FFFFFF');

  const borderColor = selected
    ? '#1D4ED8'
    : (spec.stroke ?? (kind === 'sticky' ? '#D97706' : '#141413'));

  return (
    <div
      className="flex h-full w-full items-center justify-center p-3 text-center transition-shadow duration-150"
      style={{
        backgroundColor: bgFill,
        border: `1.5px ${strokeStyle} ${borderColor}`,
        borderRadius: shapeRadius,
        boxShadow:
          kind === 'sticky'
            ? '0 6px 14px -8px rgba(20, 20, 19, 0.25)'
            : selected
              ? '0 0 0 3px rgba(29, 78, 216, 0.14)'
              : 'none',
      }}
    >
      {resizer}
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border !border-ink-muted !bg-paper-card"
      />
      <span className="text-sm font-medium text-ink">{node.label}</span>
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border !border-cobalt !bg-paper-card"
      />
    </div>
  );
}
