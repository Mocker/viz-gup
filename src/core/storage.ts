import { get, set } from 'idb-keyval';

const DRAFT_KEY = 'viz-pub:draft:v1';

export interface StoredDraft {
  filename: string;
  markdown: string;
  updatedAt: number;
}

interface FilePickerAcceptType {
  description?: string;
  accept: Record<string, string[]>;
}

interface FileSystemWritableFileStreamLike {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

export interface FileSystemFileHandleLike {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<FileSystemWritableFileStreamLike>;
}

interface WindowWithFsApi extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: FilePickerAcceptType[];
  }) => Promise<FileSystemFileHandleLike[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: FilePickerAcceptType[];
  }) => Promise<FileSystemFileHandleLike>;
}

const VIZ_FILE_TYPES: FilePickerAcceptType[] = [
  {
    description: 'viz.gup.io Markdown (.viz.md, .md)',
    accept: {
      'text/markdown': ['.viz.md', '.md'],
      'text/plain': ['.viz.md', '.md'],
    },
  },
];

export function supportsFileSystemAccess(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as WindowWithFsApi;
  return typeof w.showOpenFilePicker === 'function' && typeof w.showSaveFilePicker === 'function';
}

export async function saveDraftToIndexedDb(filename: string, markdown: string): Promise<void> {
  try {
    const draft: StoredDraft = { filename, markdown, updatedAt: Date.now() };
    await set(DRAFT_KEY, draft);
  } catch {
    // Ignore storage errors in private browsing or restricted contexts
  }
}

export async function loadDraftFromIndexedDb(): Promise<StoredDraft | null> {
  try {
    const draft = await get<StoredDraft>(DRAFT_KEY);
    return draft ?? null;
  } catch {
    return null;
  }
}

export async function openLocalVizFile(): Promise<{
  filename: string;
  markdown: string;
  handle: FileSystemFileHandleLike | null;
} | null> {
  const w = window as WindowWithFsApi;
  if (typeof w.showOpenFilePicker === 'function') {
    try {
      const [handle] = await w.showOpenFilePicker({
        multiple: false,
        types: VIZ_FILE_TYPES,
      });
      if (!handle) return null;
      const file = await handle.getFile();
      const markdown = await file.text();
      return { filename: file.name, markdown, handle };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null;
      throw err;
    }
  }

  // Fallback for Firefox / Safari
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.viz.md,.md,text/markdown,text/plain';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const markdown = await file.text();
      resolve({ filename: file.name, markdown, handle: null });
    };
    input.click();
  });
}

export async function saveLocalVizFile(
  filename: string,
  markdown: string,
  existingHandle: FileSystemFileHandleLike | null,
  saveAs = false
): Promise<{ filename: string; handle: FileSystemFileHandleLike | null } | null> {
  const w = window as WindowWithFsApi;

  if (existingHandle && !saveAs) {
    const writable = await existingHandle.createWritable();
    await writable.write(markdown);
    await writable.close();
    return { filename: existingHandle.name, handle: existingHandle };
  }

  if (typeof w.showSaveFilePicker === 'function') {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName: filename.endsWith('.md') ? filename : `${filename}.viz.md`,
        types: VIZ_FILE_TYPES,
      });
      const writable = await handle.createWritable();
      await writable.write(markdown);
      await writable.close();
      return { filename: handle.name, handle };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null;
      throw err;
    }
  }

  // Fallback download for browsers without File System Access API
  downloadVizFile(filename, markdown);
  return { filename: filename.endsWith('.md') ? filename : `${filename}.viz.md`, handle: null };
}

export function uploadVizFile(): Promise<{ filename: string; markdown: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.viz.md,.md,text/markdown,text/plain';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const markdown = await file.text();
      resolve({ filename: file.name, markdown });
    };
    input.click();
  });
}

export function downloadVizFile(filename: string, markdown: string): void {
  const safeName = filename.endsWith('.md') ? filename : `${filename}.viz.md`;
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const audioKey = (stepId: string) => `viz-pub:audio:v1:${stepId}`;

export async function saveStepAudioBlob(stepId: string, blob: Blob): Promise<void> {
  try {
    await set(audioKey(stepId), blob);
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadStepAudioBlob(stepId: string): Promise<Blob | null> {
  try {
    const blob = await get<Blob>(audioKey(stepId));
    return blob ?? null;
  } catch {
    return null;
  }
}

