import { exifDate, fitSize, photoSide } from './photos';
import { localToday, type Photo } from './research';

/**
 * Photo images live in their own database so the project database keeps its version, and a project
 * record stays small. Keys are photo ids; values hold a JPEG blob without any metadata and when it was saved.
 */
type Stored = { blob: Blob; savedAt: number };
const databaseName = 'research-studio-photos';
const storeName = 'photos';

function openPhotos(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('브라우저 저장소를 사용할 수 없습니다.'));
      return;
    }
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('사진 저장소를 여는 중입니다.'));
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, done: (value: T) => void) => void): Promise<T> {
  const db = await openPhotos();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      let result: T;
      run(transaction.objectStore(storeName), value => {
        result = value;
      });
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error ?? new Error('사진을 저장하지 못했습니다.'));
    });
  } finally {
    db.close();
  }
}

export const putPhoto = (id: string, blob: Blob) =>
  withStore<void>('readwrite', (store, done) => {
    store.put({ blob, savedAt: Date.now() } satisfies Stored, id);
    done();
  });

export async function getPhotos(ids: readonly string[]): Promise<Map<string, Blob>> {
  if (!ids.length) return new Map();
  return withStore('readonly', (store, done) => {
    const found = new Map<string, Blob>();
    done(found);
    for (const id of new Set(ids)) {
      const request = store.get(id);
      request.onsuccess = () => {
        if (request.result?.blob instanceof Blob) found.set(id, request.result.blob);
      };
    }
  });
}

/**
 * Removes stored images that no project refers to any more, in any slot, draft or version. Images
 * saved in the last day stay, so a photo just added in another tab, or a removal the teacher may
 * still undo, keeps its image.
 */
export async function prunePhotos(keep: ReadonlySet<string>, now = Date.now()) {
  return withStore<number>('readwrite', (store, done) => {
    let removed = 0;
    done(0);
    const request = store.openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        done(removed);
        return;
      }
      const value = cursor.value as Partial<Stored> | undefined;
      if (!keep.has(String(cursor.key)) && !(typeof value?.savedAt === 'number' && now - value.savedAt < 24 * 60 * 60 * 1000)) {
        cursor.delete();
        removed += 1;
      }
      cursor.continue();
    };
  });
}

/** Every photo id a project refers to, in its evidence, its draft and its saved versions. */
export function photoIds(project: {
  evidence: { photos?: Photo[] };
  draft: { evidence: { photos?: Photo[] } } | null;
  history: { draft: { evidence: { photos?: Photo[] } } }[];
}) {
  const ids = new Set<string>();
  for (const evidence of [project.evidence, project.draft?.evidence, ...project.history.map(item => item.draft.evidence)]) {
    for (const photo of evidence?.photos ?? []) ids.add(photo.id);
  }
  return ids;
}

export type ProcessedPhoto = { blob: Blob; width: number; height: number; takenAt: string };

/**
 * Reads a photo the teacher chose, turns it upright, shrinks it and saves it again as JPEG. Drawing
 * it on a canvas leaves out location, camera and every other detail stored with the original.
 */
export async function processPhoto(file: File): Promise<ProcessedPhoto> {
  const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
  const day = exifDate(head) ?? (file.lastModified ? localToday(new Date(file.lastModified)) : '');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`${file.name}: 이 브라우저에서 열 수 없는 사진입니다. JPG나 PNG로 바꿔 주세요.`);
  }
  const size = fitSize(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('사진을 처리할 수 없습니다.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size.width, size.height);
  context.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  return { blob: await canvasJpeg(canvas), ...size, takenAt: day };
}

export function canvasJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('사진을 저장하지 못했습니다.'))), 'image/jpeg', 0.82),
  );
}

export const maxPhotoBytes = 2_000_000;
export { photoSide };

async function blobData(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:image/jpeg;base64,${btoa(binary)}`;
}

/** The images of the given photos as data URLs, for a backup file. Missing images are left out. */
export async function photoFiles(ids: Iterable<string>): Promise<Record<string, string>> {
  const blobs = await getPhotos([...ids]);
  const files: Record<string, string> = {};
  for (const [id, blob] of blobs) files[id] = await blobData(blob);
  return files;
}

/**
 * Stores the images a backup carries. Only JPEG data for photo ids the restored projects use is
 * read; anything else in the file is ignored.
 */
export async function restorePhotoFiles(value: unknown, wanted: ReadonlySet<string>) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 0;
  let stored = 0;
  for (const [id, data] of Object.entries(value as Record<string, unknown>)) {
    if (!wanted.has(id) || typeof data !== 'string' || !data.startsWith('data:image/jpeg;base64,') || data.length > maxPhotoBytes * 1.4)
      continue;
    try {
      const binary = atob(data.slice(data.indexOf(',') + 1));
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8) continue;
      await putPhoto(id, new Blob([bytes], { type: 'image/jpeg' }));
      stored += 1;
    } catch {
      /* A damaged image is skipped; the photo then shows as missing. */
    }
  }
  return stored;
}

/** Object URLs for showing stored photos; the caller revokes them. */
export async function photoUrls(ids: readonly string[]) {
  const blobs = await getPhotos(ids);
  return new Map([...blobs].map(([id, blob]) => [id, URL.createObjectURL(blob)]));
}
