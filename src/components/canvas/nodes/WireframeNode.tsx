import { Handle, NodeResizer, Position, type Node, type NodeProps } from '@xyflow/react';
import { FileText } from 'lucide-react';
import type { VizNode } from '@/core/schema';

export type WireframeFlowNodeData = {
  node: VizNode;
  hasCard: boolean;
};

export type WireframeFlowNode = Node<WireframeFlowNodeData, 'wireframe'>;

export function WireframeNode({ data, selected }: NodeProps<WireframeFlowNode>) {
  const { node, hasCard } = data;
  const preset = node.wireframeSpec?.preset ?? 'browser';
  const elements = node.wireframeSpec?.elements ?? ['Header', 'Primary Action'];

  return (
    <div
      className={
        selected
          ? 'flex h-full w-full flex-col overflow-hidden rounded-lg border-[1.5px] border-cobalt bg-paper-card shadow-[0_8px_24px_-10px_rgba(29,78,216,0.28)]'
          : 'flex h-full w-full flex-col overflow-hidden rounded-lg border-[1.5px] border-ink bg-paper-card shadow-[0_4px_14px_-8px_rgba(20,20,19,0.2)]'
      }
    >
      <NodeResizer
        isVisible={selected}
        minWidth={150}
        minHeight={120}
        lineStyle={{ borderColor: '#1D4ED8' }}
        handleStyle={{
          width: 8,
          height: 8,
          borderRadius: 2,
          backgroundColor: '#FFFFFF',
          borderColor: '#1D4ED8',
        }}
      />

      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-[1.5px] !border-ink !bg-paper-card"
      />

      {/* Wireframe chrome header */}
      <div className="flex items-center justify-between border-b border-rule bg-paper-subtle px-2.5 py-1.5">
        {preset === 'mobile' ? (
          <div className="mx-auto h-1.5 w-10 rounded-full bg-rule-strong" />
        ) : (
          <div className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rule-strong" />
            <span className="h-2 w-2 rounded-full bg-rule-strong" />
            <span className="h-2 w-2 rounded-full bg-rule-strong" />
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[11px] text-ink-muted">{preset}</span>
          {hasCard && (
            <FileText className="h-3 w-3 text-cobalt" strokeWidth={1.75} />
          )}
        </div>
      </div>

      {/* Wireframe body */}
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <div className="truncate text-sm font-semibold text-ink">{node.label}</div>
        <div className="flex flex-1 flex-col justify-center gap-1.5">
          {elements.slice(0, 3).map((el, i) => (
            <div
              key={`${el}-${i}`}
              className={
                i === elements.length - 1
                  ? 'truncate rounded bg-cobalt-tint px-2 py-1 text-xs font-medium text-cobalt'
                  : 'truncate rounded bg-paper-subtle px-2 py-1 text-xs text-ink-muted'
              }
            >
              {el}
            </div>
          ))}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-[1.5px] !border-cobalt !bg-paper-card"
      />
    </div>
  );
}
