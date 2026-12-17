import { getProfile, isProfileId, profile, profiles, type ProfileId } from './competition';
import { isPeerReview, reviewLimit, type PeerReview } from './review';
import { photoLimit } from './photos';
import { aiActions, aiLogLimit, checkLimit, isDay, type AiLogEntry } from './submission';
import {
  evidenceEntered,
  blankLesson,
  blankMetric,
  historyLimit,
  metricLimit,
  referenceLimit,
  selfNoteLimit,
  type Draft,
  type DraftVersion,
  type Evidence,
  type Metric,
  type Project,
  type ProjectStats,
  type Research,
  type SelfScore,
} from './research';

export type Snapshot = { revision: number; project: Project; savedAt?: string };
const databaseName = 'elementary-research-studio-v1';

/**
 * Each project is stored under a slot key. A contest's first project keeps the key earlier versions
 * used, so saved work opens without migration; further projects add `#id` to the contest id.
 */
export const defaultSlot = (id: ProfileId) => (id === profile.id ? 'current' : id);
export const newSlot = (id: ProfileId, suffix: string) => `${id}#${suffix}`;
export const slotBelongsTo = (slot: string, id: ProfileId) => slot === defaultSlot(id) || slot.startsWith(`${id}#`);
export const projectLimit = 10;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('브라우저 저장소를 사용할 수 없습니다.'));
      return;
    }
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('project');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('브라우저 저장소를 여는 중입니다.'));
  });
}

export async function loadProject(id: ProfileId = profile.id, slot = defaultSlot(id)): Promise<Snapshot | null> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('project', 'readonly').objectStore('project').get(slot);
      request.onsuccess = () => {
        try {
          const value = request.result;
          if (!value) {
            resolve(null);
            return;
          }
          if (!Number.isSafeInteger(value.revision) || value.revision < 0) throw new Error('저장 기록을 읽을 수 없습니다.');
          const project = parseBackup(JSON.stringify(value.project));
          if (project.profileId !== id) throw new Error('저장한 프로젝트의 대회가 일치하지 않습니다.');
          resolve({ revision: value.revision, project, savedAt: typeof value.savedAt === 'string' ? value.savedAt : undefined });
        } catch (error) {
          reject(error);
        }
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export class StorageConflict extends Error {}

export async function saveProject(project: Project, revision: number, slot = defaultSlot(project.profileId)): Promise<number> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction('project', 'readwrite');
      const store = transaction.objectStore('project');
      const key = slot;
      const request = store.get(key);
      const next = revision + 1;
      let conflict = false;
      request.onsuccess = () => {
        if ((request.result?.revision ?? 0) !== revision) {
          conflict = true;
          transaction.abort();
          return;
        }
        store.put({ revision: next, project, savedAt: new Date().toISOString() } satisfies Snapshot, key);
      };
      transaction.oncomplete = () => resolve(next);
      transaction.onabort = () => reject(conflict ? new StorageConflict('다른 탭의 저장과 충돌했습니다.') : transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export type SavedProject = { slot: string; project: Project; savedAt?: string };

/** Every readable project of one contest, the first project first and the rest newest first. */
export async function listProjects(id: ProfileId): Promise<SavedProject[]> {
  const db = await openDatabase();
  try {
    const entries = await new Promise<SavedProject[]>((resolve, reject) => {
      const found: SavedProject[] = [];
      const request = db.transaction('project', 'readonly').objectStore('project').openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve(found);
          return;
        }
        const slot = String(cursor.key);
        if (slotBelongsTo(slot, id)) {
          try {
            const project = parseBackup(JSON.stringify(cursor.value.project));
            if (project.profileId === id)
              found.push({ slot, project, savedAt: typeof cursor.value.savedAt === 'string' ? cursor.value.savedAt : undefined });
          } catch {
            /* An unreadable record is skipped here and reported when it is opened. */
          }
        }
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
    const first = defaultSlot(id);
    return entries.sort((a, b) => (a.slot === first ? -1 : b.slot === first ? 1 : (b.savedAt ?? '').localeCompare(a.savedAt ?? '')));
  } finally {
    db.close();
  }
}

export async function deleteProject(slot: string) {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('project', 'readwrite');
      transaction.objectStore('project').delete(slot);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** Every readable project in this browser, contest by contest in the order the picker shows them. */
export async function listAllProjects(): Promise<SavedProject[]> {
  return (await Promise.all(profiles.map(item => listProjects(item.id)))).flat();
}

/** Writes a project over whatever the slot holds; used only for slots a restore found empty or blank. */
export async function putProject(project: Project, slot: string) {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('project', 'readwrite');
      const store = transaction.objectStore('project');
      const request = store.get(slot);
      request.onsuccess = () => {
        const revision = Number.isSafeInteger(request.result?.revision) ? request.result.revision : 0;
        store.put({ revision: revision + 1, project, savedAt: new Date().toISOString() } satisfies Snapshot, slot);
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** True for a project with nothing written, which a restore may replace. */
export const isBlankProject = (project: Project) =>
  !project.draft && !Object.values(project.inputs).some(value => value.trim()) && !evidenceEntered(project.evidence);

export const fullBackupKind = 'research-studio-all-projects';

/** One file holding every project of every contest, so a teacher can move all work to another device. */
export function makeFullBackup(projects: readonly Project[], savedAt = new Date().toISOString(), photoFiles: Record<string, string> = {}) {
  return JSON.stringify(
    { kind: fullBackupKind, version: 1, savedAt, projects, ...(Object.keys(photoFiles).length ? { photoFiles } : {}) },
    null,
    2,
  );
}

/** The projects of a full backup, or null when the text is a single project backup. */
export function parseFullBackup(text: string): Project[] | null {
  const value: unknown = JSON.parse(text);
  if (!record(value) || value.kind !== fullBackupKind) return null;
  if (value.version !== 1 || !Array.isArray(value.projects) || value.projects.length > profiles.length * projectLimit) {
    throw new Error('전체 백업 파일의 형식을 확인해 주세요.');
  }
  return value.projects.map(item => parseBackup(JSON.stringify(item)));
}

export type RestorePlan = { writes: { slot: string; project: Project }[]; duplicates: number; overLimit: number };

/**
 * Decides where each project of a full backup goes. Nothing written is overwritten: a project goes to
 * its contest's first slot if that is empty or blank, otherwise to a new slot. Projects already in the
 * browser are skipped, and a contest never ends up with more than the project limit.
 */
export function planRestore(existing: readonly SavedProject[], incoming: readonly Project[], makeId: () => string): RestorePlan {
  const known = new Set(existing.filter(item => !isBlankProject(item.project)).map(item => JSON.stringify(item.project)));
  const taken = new Set(existing.filter(item => !isBlankProject(item.project)).map(item => item.slot));
  const used = new Set(existing.map(item => item.slot));
  const plan: RestorePlan = { writes: [], duplicates: 0, overLimit: 0 };
  for (const project of incoming) {
    const text = JSON.stringify(project);
    if (known.has(text) || isBlankProject(project)) {
      plan.duplicates += 1;
      continue;
    }
    const count = [...taken].filter(slot => slotBelongsTo(slot, project.profileId)).length;
    if (count >= projectLimit) {
      plan.overLimit += 1;
      continue;
    }
    const first = defaultSlot(project.profileId);
    let slot = taken.has(first) ? '' : first;
    while (!slot || (slot !== first && used.has(slot))) slot = newSlot(project.profileId, makeId());
    known.add(text);
    taken.add(slot);
    used.add(slot);
    plan.writes.push({ slot, project });
  }
  return plan;
}

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const shortText = (value: unknown): value is string => typeof value === 'string' && value.length <= 4000;
const textFields = (value: unknown, keys: string[]) => record(value) && keys.every(key => shortText(value[key]));
const optionalBoolean = (value: unknown) => value === undefined || typeof value === 'boolean';
// Fields added after version 2 shipped; older projects simply lack them.
/** A paired test kept with a metric: numbers only, never the students' scores. */
const statNumbers = ['n', 'excluded', 'beforeMean', 'beforeSd', 'afterMean', 'afterSd', 'diffMean', 'diffSd', 'df'];
const nullableNumber = (value: unknown) => value === null || (typeof value === 'number' && Number.isFinite(value));
const optionalSignedRank = (value: unknown) =>
  value === undefined ||
  (record(value) &&
    Object.keys(value).every(key => ['beforeMedian', 'afterMedian', 'changed', 'z', 'p', 'r'].includes(key)) &&
    ['beforeMedian', 'afterMedian', 'changed'].every(key => typeof value[key] === 'number' && Number.isFinite(value[key])) &&
    ['z', 'p', 'r'].every(key => nullableNumber(value[key])));
const optionalStats = (value: unknown) =>
  value === undefined ||
  (record(value) &&
    Object.keys(value).every(key => [...statNumbers, 't', 'p', 'd', 'wilcoxon', 'method'].includes(key)) &&
    optionalSignedRank(value.wilcoxon) &&
    (value.method === undefined || (value.method === 'wilcoxon' && value.wilcoxon !== undefined)) &&
    statNumbers.every(key => typeof value[key] === 'number' && Number.isFinite(value[key])) &&
    ['t', 'p', 'd'].every(key => value[key] === null || (typeof value[key] === 'number' && Number.isFinite(value[key]))));
const optionalText = (value: unknown, keys: string[], max = 200) =>
  record(value) && keys.every(key => value[key] === undefined || (typeof value[key] === 'string' && (value[key] as string).length <= max));
const isInputs = (value: unknown) =>
  textFields(value, ['title', 'subject', 'grade', 'count', 'baseline', 'goal', 'unit', 'period']) &&
  optionalText(value, ['model', 'tasks', 'perTask', 'tool']) &&
  optionalText(value, ['standards', 'terms'], 1000) &&
  optionalText(value, ['method'], 1500);
const isReferences = (value: unknown) =>
  value === undefined ||
  (Array.isArray(value) &&
    value.length <= referenceLimit &&
    value.every(
      item =>
        textFields(item, ['id', 'author', 'year', 'title', 'source', 'note']) &&
        (item.kind === undefined || ['journal', 'book', 'thesis', 'report', 'web'].includes(item.kind)),
    ));
const pixels = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= 10000;
/** Photo descriptions only; the images themselves are checked when a backup's photo files are read. */
const isPhotos = (value: unknown) =>
  value === undefined ||
  (Array.isArray(value) &&
    value.length <= photoLimit &&
    value.every(
      item =>
        textFields(item, ['id', 'lessonId', 'caption', 'takenAt']) &&
        item.id.length <= 100 &&
        item.lessonId.length <= 100 &&
        item.caption.length <= 200 &&
        (item.takenAt === '' || /^\d{4}-\d{2}-\d{2}$/.test(item.takenAt)) &&
        pixels(item.width) &&
        pixels(item.height) &&
        Number.isSafeInteger(item.masked) &&
        item.masked >= 0 &&
        item.masked <= 999 &&
        typeof item.checked === 'boolean',
    ));
const metricText = ['label', 'unit', 'before', 'beforeN', 'after', 'afterN'];
const statuses = new Set(['done', 'changed', 'skipped']);

function isEvidenceV1(value: unknown) {
  return (
    record(value) &&
    Array.isArray(value.lessons) &&
    value.lessons.length <= 40 &&
    value.lessons.every(lesson => textFields(lesson, ['id', 'date', 'activity', 'observation'])) &&
    record(value.metric) &&
    textFields(value.metric, metricText) &&
    typeof value.metric.sameGroup === 'boolean'
  );
}

function isEvidence(value: unknown) {
  return (
    record(value) &&
    Array.isArray(value.lessons) &&
    value.lessons.length <= 40 &&
    value.lessons.every(
      lesson =>
        textFields(lesson, ['id', 'date', 'activity', 'observation', 'planned', 'note']) &&
        statuses.has((lesson as Record<string, unknown>).status as string) &&
        optionalText(lesson, ['participants', 'artifact']),
    ) &&
    Array.isArray(value.metrics) &&
    value.metrics.length <= metricLimit &&
    value.metrics.every(
      metric =>
        textFields(metric, ['id', ...metricText, 'missing']) &&
        typeof (metric as Record<string, unknown>).sameGroup === 'boolean' &&
        optionalText(metric, ['beforeDate', 'afterDate', 'levelsBefore', 'levelsAfter']) &&
        optionalStats((metric as Record<string, unknown>).stats),
    ) &&
    isReferences(value.references) &&
    isPhotos(value.photos) &&
    optionalBoolean(value.photoConsent) &&
    optionalBoolean(value.charts)
  );
}

/** Version 1 kept one measurement and no link to the plan. */
function migrateEvidence(value: Record<string, unknown>): Evidence {
  const lessons = (value.lessons as Record<string, string>[]).map(lesson => ({
    ...blankLesson,
    id: lesson.id,
    date: lesson.date,
    activity: lesson.activity,
    observation: lesson.observation,
  }));
  const metric = value.metric as Record<string, string | boolean>;
  const used = metricText.some(key => key !== 'unit' && String(metric[key]).trim()) || metric.sameGroup === true;
  return { lessons, metrics: used ? [{ ...blankMetric, ...(metric as Partial<Metric>), id: 'metric-1', missing: '' }] : [] };
}

function isTable(value: unknown) {
  const fourCells = (cells: unknown) => Array.isArray(cells) && cells.length === 4 && cells.every(shortText);
  return (
    record(value) &&
    shortText(value.title) &&
    fourCells(value.headers) &&
    Array.isArray(value.rows) &&
    value.rows.length <= 40 &&
    value.rows.every(fourCells)
  );
}

function isSections(value: unknown, ids: string[]) {
  return (
    Array.isArray(value) &&
    value.length === ids.length &&
    value.every(
      (section, index) =>
        record(section) &&
        section.id === ids[index] &&
        shortText(section.title) &&
        Array.isArray(section.paragraphs) &&
        section.paragraphs.length <= 50 &&
        section.paragraphs.every(shortText) &&
        optionalBoolean(section.missing) &&
        optionalBoolean(section.edited) &&
        (section.table === undefined || isTable(section.table)) &&
        (section.basis === undefined || (typeof section.basis === 'string' && section.basis.length <= 40)) &&
        (section.review === undefined ||
          (Array.isArray(section.review) && section.review.length <= 50 && section.review.every(shortText))) &&
        optionalBoolean(section.tableEdited) &&
        (section.tableReview === undefined || isTable(section.tableReview)) &&
        optionalBoolean(section.ai) &&
        [section.reviewBasis, section.tableBasis].every(value => value === undefined || (typeof value === 'string' && value.length <= 40)),
    )
  );
}

const planIds = ['need', 'question', 'design', 'schedule', 'measure', 'expected'];
const reportIds = ['overview', 'method', 'practice', 'results', 'conclusion', 'appendix'];

function readDraft(value: unknown, version: 1 | 2): Draft {
  const evidenceValid = version === 1 ? isEvidenceV1 : isEvidence;
  const summaryValid =
    value &&
    record(value) &&
    (value.summary === undefined ||
      (Array.isArray(value.summary) && value.summary.length <= 10 && value.summary.every(item => item === null || shortText(item))));
  if (
    !record(value) ||
    !isInputs(value.inputs) ||
    !evidenceValid(value.evidence) ||
    !isSections(value.plan, planIds) ||
    !isSections(value.report, reportIds) ||
    !summaryValid
  ) {
    throw new Error('백업의 문서 구조를 확인해 주세요.');
  }
  const draft = value as unknown as Draft;
  return version === 1 ? { ...draft, evidence: migrateEvidence(value.evidence as Record<string, unknown>) } : draft;
}

/** Reads a backup or a stored project and upgrades version 1 data so older backups keep opening. */
export function parseBackup(text: string): Project {
  const value: unknown = JSON.parse(text);
  const version = record(value) ? value.version : undefined;
  if (
    !record(value) ||
    (version !== 1 && version !== 2) ||
    !isProfileId(value.profileId) ||
    !isInputs(value.inputs) ||
    !(version === 1 ? isEvidenceV1 : isEvidence)(value.evidence)
  ) {
    throw new Error('이 앱에서 만든 연구 프로젝트 백업을 선택해 주세요.');
  }
  const profileId = value.profileId;
  const draft = value.draft === null ? null : readDraft(value.draft, version);
  if (version === 1) {
    // Profiles had no revision before version 2, so the project follows the current one.
    return {
      version: 2,
      profileId,
      profileRevision: getProfile(profileId).revision,
      inputs: value.inputs as Research,
      evidence: migrateEvidence(value.evidence as Record<string, unknown>),
      draft,
      history: [],
      ignoredFindings: [],
      name: '',
    };
  }
  const history = value.history;
  if (
    !shortText(value.profileRevision) ||
    !Array.isArray(history) ||
    history.length > historyLimit ||
    !history.every(item => textFields(item, ['id', 'savedAt', 'reason']))
  ) {
    throw new Error('백업의 버전 기록을 확인해 주세요.');
  }
  // Added after version 2 shipped, so older version 2 backups have no list.
  const ignored = value.ignoredFindings ?? [];
  if (!Array.isArray(ignored) || ignored.length > 200 || !ignored.every(item => typeof item === 'string' && item.length <= 200)) {
    throw new Error('백업의 식별 정보 점검 기록을 확인해 주세요.');
  }
  const name = value.name ?? '';
  if (typeof name !== 'string' || name.length > 80) throw new Error('백업의 프로젝트 이름을 확인해 주세요.');
  // Peer comments and the teacher's own timing were added later still; both are optional.
  const reviews = value.reviews;
  if (reviews !== undefined && (!Array.isArray(reviews) || reviews.length > reviewLimit || !reviews.every(isPeerReview)))
    throw new Error('백업의 동료 검토 의견을 확인해 주세요.');
  const stats = value.stats;
  const day = (item: unknown) => item === undefined || (typeof item === 'string' && item.length <= 40);
  if (
    stats !== undefined &&
    !(
      record(stats) &&
      day(stats.startedAt) &&
      day(stats.firstDraftAt) &&
      (stats.exported === undefined || (record(stats.exported) && day(stats.exported.plan) && day(stats.exported.report)))
    )
  )
    throw new Error('백업의 작성 기록을 확인해 주세요.');
  // The AI log, the final check and the deadline came with the submission tools; all optional.
  const aiLog = value.aiLog;
  if (
    aiLog !== undefined &&
    !(
      Array.isArray(aiLog) &&
      aiLog.length <= aiLogLimit &&
      aiLog.every(
        item =>
          record(item) &&
          Object.keys(item).every(key => ['at', 'action', 'target'].includes(key)) &&
          typeof item.at === 'string' &&
          item.at.length <= 40 &&
          aiActions.includes(item.action as AiLogEntry['action']) &&
          typeof item.target === 'string' &&
          item.target.length <= 200,
      )
    )
  )
    throw new Error('백업의 AI 활용 기록을 확인해 주세요.');
  const checks = value.checks;
  if (
    checks !== undefined &&
    !(Array.isArray(checks) && checks.length <= checkLimit && checks.every(item => typeof item === 'string' && item.length <= 80))
  )
    throw new Error('백업의 제출 점검 기록을 확인해 주세요.');
  const deadline = value.deadline;
  if (deadline !== undefined && !isDay(deadline)) throw new Error('백업의 제출 마감일을 확인해 주세요.');
  const selfReview = value.selfReview;
  if (
    selfReview !== undefined &&
    !(
      record(selfReview) &&
      Object.keys(selfReview).length <= 30 &&
      Object.entries(selfReview).every(
        ([key, item]) =>
          key.length <= 60 &&
          record(item) &&
          Object.keys(item).every(field => field === 'score' || field === 'note') &&
          typeof item.score === 'number' &&
          Number.isFinite(item.score) &&
          item.score >= 0 &&
          item.score <= 100 &&
          typeof item.note === 'string' &&
          item.note.length <= selfNoteLimit,
      )
    )
  )
    throw new Error('백업의 모의 심사 기록을 확인해 주세요.');
  return {
    version: 2,
    profileId,
    profileRevision: value.profileRevision,
    inputs: value.inputs as Research,
    evidence: value.evidence as Evidence,
    draft,
    history: history.map(item => ({ ...(item as DraftVersion), draft: readDraft((item as Record<string, unknown>).draft, 2) })),
    ignoredFindings: ignored as string[],
    name,
    ...(reviews ? { reviews: reviews as PeerReview[] } : {}),
    ...(stats ? { stats: stats as ProjectStats } : {}),
    ...(aiLog ? { aiLog: aiLog as AiLogEntry[] } : {}),
    ...(checks ? { checks: checks as string[] } : {}),
    ...(deadline ? { deadline } : {}),
    ...(selfReview ? { selfReview: selfReview as Record<string, SelfScore> } : {}),
  };
}

/** Whether the browser promised to keep this site's storage. `null` means the API is unavailable. */
export async function storagePersisted(): Promise<boolean | null> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : null;
  } catch {
    return null;
  }
}

/** Asks the browser not to evict saved projects. Browsers decide without prompting in most cases. */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    return navigator.storage?.persist ? await navigator.storage.persist() : null;
  } catch {
    return null;
  }
}

export const projectChannelName = 'research-studio-projects';
export type ProjectSaved = { type: 'saved'; profileId: ProfileId; slot: string; revision: number };
