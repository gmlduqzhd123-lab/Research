import { aiFiles } from './aiCheck';
import { previousSuggestions } from './aiBundle';

/**
 * Where an AI work folder goes. Chrome and Edge on a computer can write into a folder the teacher
 * picks and read Claude's answer from it later, so nothing has to be downloaded or uploaded. Other
 * browsers get the same files as a ZIP and pick the answer file by hand.
 */
export type AiFile = { path: string; data: string | Blob };

type Permission = 'granted' | 'denied' | 'prompt';
type FolderHandle = FileSystemDirectoryHandle & {
  queryPermission?: (options: { mode: 'readwrite' }) => Promise<Permission>;
  requestPermission?: (options: { mode: 'readwrite' }) => Promise<Permission>;
};
type Picker = (options: { id?: string; mode?: 'readwrite'; startIn?: string }) => Promise<FolderHandle>;

const picker = () => (globalThis as unknown as { showDirectoryPicker?: Picker }).showDirectoryPicker;
export const folderSupported = () => typeof picker() === 'function';

const databaseName = 'research-studio-ai';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('folders');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function store<T>(mode: IDBTransactionMode, run: (folders: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction('folders', mode).objectStore('folders'));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

/** The folder last written for this project, kept so the next round goes to the same place. */
export const savedFolder = (key: string) => store<FolderHandle | undefined>('readonly', folders => folders.get(key)).catch(() => undefined);
const rememberFolder = (key: string, handle: FolderHandle) => store('readwrite', folders => folders.put(handle, key));

/** Asks again for access when the browser forgot it; needs a click, which every caller comes from. */
async function allowed(handle: FolderHandle) {
  if (!handle.queryPermission || !handle.requestPermission) return true;
  if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
  return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
}

/** The teacher picks where the work folder goes; the app makes the folder inside it. */
export async function pickFolder(name: string): Promise<FolderHandle | null> {
  const show = picker();
  if (!show) return null;
  try {
    const parent = await show({ id: 'research-studio-ai', mode: 'readwrite', startIn: 'documents' });
    return (await parent.getDirectoryHandle(name, { create: true })) as FolderHandle;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
}

async function writeFile(folder: FileSystemDirectoryHandle, path: string, data: string | Blob) {
  const parts = path.split('/');
  let directory = folder;
  for (const part of parts.slice(0, -1)) directory = await directory.getDirectoryHandle(part, { create: true });
  const file = await directory.getFileHandle(parts.at(-1)!, { create: true });
  const writable = await file.createWritable();
  await writable.write(data);
  await writable.close();
}

/**
 * Writes the work files. Photos from an earlier round are cleared first so a photo the teacher has
 * since taken out does not stay behind. Claude's answer to the earlier request is kept under another
 * name, so neither the app nor Claude takes it for the answer to this one.
 * Returns whether an earlier answer was set aside.
 */
export async function writeFolder(handle: FolderHandle, key: string, files: readonly AiFile[]) {
  if (!(await allowed(handle))) throw new Error('폴더에 쓸 권한을 받지 못했습니다. 다시 눌러 권한을 허용해 주세요.');
  await handle.removeEntry('photos', { recursive: true }).catch(() => undefined);
  let setAside = false;
  const earlier = await handle.getFileHandle(aiFiles.suggestions).then(
    file => file.getFile(),
    () => null,
  );
  if (earlier) {
    await writeFile(handle, previousSuggestions, await earlier.text());
    await handle.removeEntry(aiFiles.suggestions);
    setAside = true;
  }
  for (const file of files) await writeFile(handle, file.path, file.data);
  await rememberFolder(key, handle).catch(() => undefined);
  return setAside;
}

/** Claude's answer in the folder, or null when it has not written one yet. */
export async function readFolderSuggestions(handle: FolderHandle): Promise<string | null> {
  if (!(await allowed(handle))) throw new Error('폴더를 읽을 권한을 받지 못했습니다. 다시 눌러 권한을 허용해 주세요.');
  try {
    const file = await (await handle.getFileHandle(aiFiles.suggestions)).getFile();
    if (file.size > 2_000_000) throw new Error('AI 제안 파일이 너무 큽니다(2MB 초과).');
    return await file.text();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return null;
    throw error;
  }
}

/** The same files in one ZIP under a folder of the given name. */
export async function makeZip(name: string, files: readonly AiFile[]) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const folder = zip.folder(name)!;
  for (const file of files) folder.file(file.path, file.data);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}
