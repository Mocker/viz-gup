import ELK from 'elkjs/lib/elk.bundled.js';
import type { ElkNode } from 'elkjs';

export interface LayoutWorkerRequest {
  requestId: number;
  graph: ElkNode;
}

export interface LayoutWorkerResponse {
  requestId: number;
  graph?: ElkNode;
  error?: string;
}

const elk = new ELK();

self.onmessage = async (event: MessageEvent<LayoutWorkerRequest>) => {
  const { requestId, graph } = event.data;
  try {
    const laidOut = await elk.layout(graph);
    const response: LayoutWorkerResponse = { requestId, graph: laidOut };
    self.postMessage(response);
  } catch (err) {
    const response: LayoutWorkerResponse = {
      requestId,
      error: err instanceof Error ? err.message : 'ELK layout failed',
    };
    self.postMessage(response);
  }
};
