import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import {
  Database,
  FileText,
  Layers,
  Server,
  Sparkles,
  StickyNote,
  User,
} from 'lucide-react';
import type { VizNode } from '@/core/schema';

export type ArchFlowNodeData = {
  node: VizNode;
  hasCard: boolean;
};

export type ArchFlowNode = Node<ArchFlowNodeData, 'arch'>;

function NodeIcon({ type }: { type: VizNode['type'] }) {
  const cls = 'h-4 w-4 shrink-0 text-ink-muted';
  switch (type) {
    case 'platform':
      return <Layers className={cls} strokeWidth={1.75} />;
    case 'database':
      return <Database className={cls} strokeWidth={1.75} />;
    case 'agent':
      return <Sparkles className="h-4 w-4 shrink-0 text-cobalt" strokeWidth={1.75} />;
    case 'actor':
      return <User className={cls} strokeWidth={1.75} />;
    case 'note':
      return <StickyNote className={cls} strokeWidth={1.75} />;
    default:
      return <Server className={cls} strokeWidth={1.75} />;
  }
}

export function ArchNode({ data, selected }: NodeProps<ArchFlowNode>) {
  const { node, hasCard } = data;

  return (
    <div
      className={
        selected
          ? 'flex h-full w-full flex-col justify-between rounded-lg border-[1.5px] border-cobalt bg-paper-card px-3.5 py-2.5 shadow-[0_6px_20px_-8px_rgba(29,78,216,0.28)] transition-shadow duration-150'
          : 'flex h-full w-full flex-col justify-between rounded-lg border border-rule-strong bg-paper-card px-3.5 py-2.5 shadow-[0_2px_8px_-4px_rgba(20,20,19,0.12)] transition-shadow duration-150 hover:border-ink'
      }
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-[1.5px] !border-ink-muted !bg-paper-card"
      />
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        className="!h-2.5 !w-2.5 !border-[1.5px] !border-ink-muted !bg-paper-card"
      />

      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <NodeIcon type={node.type} />
          <span className="truncate text-sm font-semibold text-ink">
            {node.label}
          </span>
        </div>
        {hasCard && (
          <FileText
            className="h-3.5 w-3.5 shrink-0 text-cobalt"
            strokeWidth={1.75}
            aria-label="Has attached card"
          />
        )}
      </div>

      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-ink-muted">
        <span className="truncate font-mono">
          {node.platform ?? node.type}
        </span>
        {node.subtitle && (
          <span className="truncate text-ink-muted">{node.subtitle}</span>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-[1.5px] !border-cobalt !bg-paper-card"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        className="!h-2.5 !w-2.5 !border-[1.5px] !border-cobalt !bg-paper-card"
      />
    </div>
  );
}
