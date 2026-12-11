import { getProfile, isProfileId, profile, type ProfileId } from './competition';
import { blankLesson, blankMetric, historyLimit, metricLimit, type Draft, type DraftVersion, type Evidence, type Metric, type Project, type Research } from './research';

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
const metricText = ['label', 'unit', 'before', 'beforeN', 'after', 'afterN'];
const statuses = new Set(['done', 'changed', 'skipped']);

function isEvidenceV1(value: unknown) {
  return record(value) && Array.isArray(value.lessons) && value.lessons.length <= 40
    && value.lessons.every(lesson => textFields(lesson, ['id', 'date', 'activity', 'observation']))
    && record(value.metric) && textFields(value.metric, metricText)
    && typeof value.metric.sameGroup === 'boolean';
}

function isEvidence(value: unknown) {
  return record(value) && Array.isArray(value.lessons) && value.lessons.length <= 40
    && value.lessons.every(lesson => textFields(lesson, ['id', 'date', 'activity', 'observation', 'planned', 'note']) && statuses.has((lesson as Record<string, unknown>).status as string))
    && Array.isArray(value.metrics) && value.metrics.length <= metricLimit
    && value.metrics.every(metric => textFields(metric, ['id', ...metricText, 'missing']) && typeof (metric as Record<string, unknown>).sameGroup === 'boolean');
}

/** Version 1 kept one measurement and no link to the plan. */
function migrateEvidence(value: Record<string, unknown>): Evidence {
  const lessons = (value.lessons as Record<string, string>[]).map(lesson => ({ ...blankLesson, id: lesson.id, date: lesson.date, activity: lesson.activity, observation: lesson.observation }));
  const metric = value.metric as Record<string, string | boolean>;
  const used = metricText.some(key => key !== 'unit' && String(metric[key]).trim()) || metric.sameGroup === true;
  return { lessons, metrics: used ? [{ ...blankMetric, ...(metric as Partial<Metric>), id: 'metric-1', missing: '' }] : [] };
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

const planIds = ['need', 'question', 'design', 'schedule', 'measure', 'expected'];
const reportIds = ['overview', 'method', 'practice', 'results', 'conclusion', 'appendix'];

function readDraft(value: unknown, version: 1 | 2): Draft {
  const evidenceValid = version === 1 ? isEvidenceV1 : isEvidence;
  if (!record(value) || !isInputs(value.inputs) || !evidenceValid(value.evidence) || !isSections(value.plan, planIds) || !isSections(value.report, reportIds)) {
    throw new Error('백업의 문서 구조를 확인해 주세요.');
  }
  const draft = value as unknown as Draft;
  return version === 1 ? { ...draft, evidence: migrateEvidence(value.evidence as Record<string, unknown>) } : draft;
}

/** Reads a backup or a stored project and upgrades version 1 data so older backups keep opening. */
export function parseBackup(text: string): Project {
  const value: unknown = JSON.parse(text);
  const version = record(value) ? value.version : undefined;
  if (!record(value) || (version !== 1 && version !== 2) || !isProfileId(value.profileId) || !isInputs(value.inputs)
    || !(version === 1 ? isEvidenceV1 : isEvidence)(value.evidence)) {
    throw new Error('이 앱에서 만든 연구 프로젝트 백업을 선택해 주세요.');
  }
  const profileId = value.profileId;
  const draft = value.draft === null ? null : readDraft(value.draft, version);
  if (version === 1) {
    // Profiles had no revision before version 2, so the project follows the current one.
    return {
      version: 2, profileId, profileRevision: getProfile(profileId).revision, inputs: value.inputs as Research,
      evidence: migrateEvidence(value.evidence as Record<string, unknown>), draft, history: [], ignoredFindings: [],
    };
  }
  const history = value.history;
  if (!shortText(value.profileRevision) || !Array.isArray(history) || history.length > historyLimit
    || !history.every(item => textFields(item, ['id', 'savedAt', 'reason']))) {
    throw new Error('백업의 버전 기록을 확인해 주세요.');
  }
  // Added after version 2 shipped, so older version 2 backups have no list.
  const ignored = value.ignoredFindings ?? [];
  if (!Array.isArray(ignored) || ignored.length > 200 || !ignored.every(item => typeof item === 'string' && item.length <= 200)) {
    throw new Error('백업의 식별 정보 점검 기록을 확인해 주세요.');
  }
  return {
    version: 2, profileId, profileRevision: value.profileRevision, inputs: value.inputs as Research, evidence: value.evidence as Evidence, draft,
    history: history.map(item => ({ ...(item as DraftVersion), draft: readDraft((item as Record<string, unknown>).draft, 2) })),
    ignoredFindings: ignored as string[],
  };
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
