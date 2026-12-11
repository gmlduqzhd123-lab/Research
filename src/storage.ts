import { isProfileId, profile, type ProfileId } from './competition';
import type { Project } from './research';

export type Snapshot = { revision: number; project: Project };
const databaseName = 'elementary-research-studio-v1';
const keyForProfile = (id: ProfileId) => id === profile.id ? 'current' : id;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error('브라우저 저장소를 사용할 수 없습니다.')); return; }
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('project');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('브라우저 저장소를 여는 중입니다.'));
  });
}

export async function loadProject(id: ProfileId = profile.id): Promise<Snapshot | null> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('project', 'readonly').objectStore('project').get(keyForProfile(id));
      request.onsuccess = () => {
        try {
          const value = request.result;
          if (!value) { resolve(null); return; }
          if (!Number.isSafeInteger(value.revision) || value.revision < 0) throw new Error('저장 기록을 읽을 수 없습니다.');
          const project = parseBackup(JSON.stringify(value.project));
          if (project.profileId !== id) throw new Error('저장한 프로젝트의 대회가 일치하지 않습니다.');
          resolve({ revision: value.revision, project });
        } catch (error) { reject(error); }
      };
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export class StorageConflict extends Error {}

export async function saveProject(project: Project, revision: number): Promise<number> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('project', 'readwrite');
      const store = transaction.objectStore('project');
      const key = keyForProfile(project.profileId);
      const request = store.get(key);
      const next = revision + 1;
      let conflict = false;
      request.onsuccess = () => {
        if ((request.result?.revision ?? 0) !== revision) {
          conflict = true;
          transaction.abort();
          return;
        }
        store.put({ revision: next, project } satisfies Snapshot, key);
      };
      transaction.oncomplete = () => resolve(next);
      transaction.onabort = () => reject(conflict ? new StorageConflict('다른 탭의 저장과 충돌했습니다.') : transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const shortText = (value: unknown): value is string => typeof value === 'string' && value.length <= 4000;
const textFields = (value: unknown, keys: string[]) => record(value) && keys.every(key => shortText(value[key]));
const optionalBoolean = (value: unknown) => value === undefined || typeof value === 'boolean';
const isInputs = (value: unknown) => textFields(value, ['title', 'subject', 'grade', 'count', 'baseline', 'goal', 'unit', 'period']);

function isEvidence(value: unknown) {
  return record(value) && Array.isArray(value.lessons) && value.lessons.length <= 40
    && value.lessons.every(lesson => textFields(lesson, ['id', 'date', 'activity', 'observation']))
    && record(value.metric) && textFields(value.metric, ['label', 'unit', 'before', 'beforeN', 'after', 'afterN'])
    && typeof value.metric.sameGroup === 'boolean';
}

function isTable(value: unknown) {
  const fourCells = (cells: unknown) => Array.isArray(cells) && cells.length === 4 && cells.every(shortText);
  return record(value) && shortText(value.title) && fourCells(value.headers) && Array.isArray(value.rows)
    && value.rows.length <= 40 && value.rows.every(fourCells);
}

function isSections(value: unknown, ids: string[]) {
  return Array.isArray(value) && value.length === ids.length && value.every((section, index) =>
    record(section) && section.id === ids[index] && shortText(section.title) && Array.isArray(section.paragraphs)
    && section.paragraphs.length <= 50 && section.paragraphs.every(shortText) && optionalBoolean(section.missing)
    && optionalBoolean(section.edited) && (section.table === undefined || isTable(section.table)));
}

export function parseBackup(text: string): Project {
  const value: unknown = JSON.parse(text);
  if (!record(value) || value.version !== 1 || !isProfileId(value.profileId) || !isInputs(value.inputs) || !isEvidence(value.evidence)) {
    throw new Error('이 앱에서 만든 연구 프로젝트 백업을 선택해 주세요.');
  }
  const draft = value.draft;
  if (draft !== null && (!record(draft) || !isInputs(draft.inputs) || !isEvidence(draft.evidence)
    || !isSections(draft.plan, ['need', 'question', 'design', 'schedule', 'measure', 'expected'])
    || !isSections(draft.report, ['overview', 'method', 'practice', 'results', 'conclusion', 'appendix']))) {
    throw new Error('백업의 문서 구조를 확인해 주세요.');
  }
  return value as unknown as Project;
}

/** Whether the browser promised to keep this site's storage. `null` means the API is unavailable. */
export async function storagePersisted(): Promise<boolean | null> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : null;
  } catch { return null; }
}

/** Asks the browser not to evict saved projects. Browsers decide without prompting in most cases. */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    return navigator.storage?.persist ? await navigator.storage.persist() : null;
  } catch { return null; }
}

export const projectChannelName = 'research-studio-projects';
export type ProjectSaved = { type: 'saved'; profileId: ProfileId; revision: number };
