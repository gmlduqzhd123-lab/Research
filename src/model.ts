/** The data a project holds: research inputs, evidence, drafts and their blank values. */
import { sectionBasis } from './wording';
import { getProfile, profile, type ProfileId } from './competition';
import type { PeerReview } from './review';
import type { AiLogEntry } from './submission';
import type { PairedStats } from './statistics';

export type Research = {
  title: string;
  subject: string;
  grade: string;
  count: string;
  baseline: string;
  goal: string;
  unit: string;
  period: string;
  /** Fields added later; projects saved before them simply lack them. */
  /** Lesson model id from `lessonModels` for the subject; empty or unknown means the subject's first model. */
  model?: string;
  /** Number of practice tasks (1–3); empty keeps the four-lesson plan. */
  tasks?: string;
  /** Lessons per practice task (1–4). */
  perTask?: string;
  /** Achievement standards the teacher copied from the curriculum, as written there. */
  standards?: string;
  /** Terms the report defines, one `용어: 뜻` per line. */
  terms?: string;
  /** Assessment tool id from `toolLabels`. */
  tool?: string;
  /** The research method and procedure in the teacher's own words, often carried over from the plan. */
  method?: string;
};

export type LessonStatus = 'done' | 'changed' | 'skipped';

/** One lesson as it actually ran, linked to the planned lesson it carries out. */
export type Lesson = {
  id: string;
  date: string;
  activity: string;
  observation: string;
  planned: string;
  status: LessonStatus;
  note: string;
  /** Students who actually took part, when it differs from the class or is worth recording. */
  participants?: string;
  /** Where the anonymised student work is kept, e.g. “부록 3 활동지”. */
  artifact?: string;
};

export type Metric = {
  id: string;
  label: string;
  unit: string;
  before: string;
  beforeN: string;
  after: string;
  afterN: string;
  sameGroup: boolean;
  /** How absent or excluded students were handled. */
  missing: string;
  /** Measurement dates as YYYY-MM-DD. */
  beforeDate?: string;
  afterDate?: string;
  /** Students at each level (상/중/하) as `a/b/c`, when the tool sorts students into levels. */
  levelsBefore?: string;
  levelsAfter?: string;
  /** The paired test of the students' scores, computed in the browser; the scores themselves are not kept. */
  stats?: PairedStats;
};

/** A work the teacher cited; `note` is what the study took from it, in the teacher's words. */
export type ReferenceKind = 'journal' | 'book' | 'thesis' | 'report' | 'web';

export type Reference = { id: string; author: string; year: string; title: string; source: string; note: string; kind?: ReferenceKind };

/** What the source field holds for each kind of work, shown as its hint. */
export const referenceKinds: Record<ReferenceKind, { label: string; source: string }> = {
  journal: { label: '학술지 논문', source: '예: 학술지명, 권(호), 쪽' },
  book: { label: '단행본', source: '예: 출판사' },
  thesis: { label: '학위논문', source: '예: 대학교 교육대학원 석사학위논문' },
  report: { label: '보고서·정책자료', source: '예: 발행 기관, 보고서 번호' },
  web: { label: '웹 자료', source: '예: 사이트명, URL, 접속일' },
};

/**
 * A classroom photo. The image itself stays in this browser's photo store (and the backup), resized
 * and re-encoded so location and camera details are gone; the project keeps only this description.
 */
export type Photo = {
  id: string;
  /** The lesson record the photo shows; empty until the teacher picks one. */
  lessonId: string;
  caption: string;
  /** The day the photo was taken, from the photo's own data or the file date, as YYYY-MM-DD. */
  takenAt: string;
  width: number;
  height: number;
  /** Areas the teacher covered with a mosaic. */
  masked: number;
  /** The teacher checked that no face, name tag or school name identifies a student. */
  checked: boolean;
};

export type Evidence = {
  lessons: Lesson[];
  metrics: Metric[];
  references?: Reference[];
  photos?: Photo[];
  /** The teacher confirmed portrait consent for the people in the photos; reports show photos only then. */
  photoConsent?: boolean;
  /** Put pre/post bar charts of the comparable metrics in the report, after the results table. */
  charts?: boolean;
};

export type Kind = 'plan' | 'report';

export type DataTable = { title: string; headers: [string, string, string, string]; rows: [string, string, string, string][] };

/** Rows a table may hold, as storage accepts. */
export const tableRowLimit = 40;

export type Section = {
  id: string;
  title: string;
  paragraphs: string[];
  table?: DataTable;
  missing?: boolean;
  edited?: boolean;
  /** Fingerprint of the automatic text and table an edited section started from. */
  basis?: string;
  /** The newer automatic text, kept when the evidence behind an edited section changed; the teacher re-checks it. */
  review?: string[];
  /** Fingerprint of the automatic content `review` came from; it becomes `basis` once the teacher confirms. */
  reviewBasis?: string;
  /** The teacher changed the table; it is kept when the draft is made again. */
  tableEdited?: boolean;
  /** Fingerprint of the automatic table the teacher's table started from. */
  tableBasis?: string;
  /** The newer automatic table, kept when the evidence behind an edited table changed. */
  tableReview?: DataTable;
  /** The text came from an AI suggestion the teacher took and has not yet marked as checked. */
  ai?: boolean;
};

export type Draft = {
  inputs: Research;
  evidence: Evidence;
  plan: Section[];
  report: Section[];
  /** Summary items the teacher wrote, aligned with the contest's summary headings; `null` keeps the automatic text. */
  summary?: (string | null)[];
};

export type DraftVersion = { id: string; savedAt: string; reason: string; draft: Draft };

export type Project = {
  version: 2;
  profileId: ProfileId;
  /** The contest profile revision this project's draft follows. */
  profileRevision: string;
  inputs: Research;
  evidence: Evidence;
  draft: Draft | null;
  /** Earlier drafts, newest first. */
  history: DraftVersion[];
  /** Caution-level identity findings the teacher marked as not identifying, as `type|match`. */
  ignoredFindings: string[];
  /** The teacher's own name for the project; empty means one is made from the inputs. */
  name: string;
  /** Colleagues' comments loaded from review files, newest first. */
  reviews?: PeerReview[];
  /** When the teacher reached each step; kept in this browser and the backup only, never sent anywhere. */
  stats?: ProjectStats;
  /** What the teacher did with Claude's suggestions: actions and section titles, never the text. */
  aiLog?: AiLogEntry[];
  /** Items of the final check the teacher ticked, by id. */
  checks?: string[];
  /** The submission deadline as the teacher read it in the contest notice, YYYY-MM-DD. */
  deadline?: string;
  /** The teacher's own mock judging, by review criterion id; never part of the documents. */
  selfReview?: Record<string, SelfScore>;
};

/** A score out of the criterion's points (or 1–5 where the contest gives none) and a short note. */
export type SelfScore = { score: number; note: string };
export const selfNoteLimit = 300;

export type ProjectStats = { startedAt?: string; firstDraftAt?: string; exported?: Partial<Record<Kind, string>> };

export const historyLimit = 10;

export const metricLimit = 5;

export const referenceLimit = 20;

export const kindLabels: Record<Kind, string> = { plan: '연구계획서', report: '연구보고서' };

export const blankResearch: Research = { title: '', subject: '', grade: '', count: '', baseline: '', goal: '', unit: '', period: '' };

export const blankMetric: Metric = {
  id: 'metric',
  label: '',
  unit: '',
  before: '',
  beforeN: '',
  after: '',
  afterN: '',
  sameGroup: false,
  missing: '',
};

export const blankLesson: Lesson = { id: 'lesson', date: '', activity: '', observation: '', planned: '', status: 'done', note: '' };

export const blankEvidence: Evidence = { lessons: [], metrics: [] };

export const blankReference: Reference = { id: 'reference', author: '', year: '', title: '', source: '', note: '' };

export const newId = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const newProject = (profileId: ProfileId): Project => ({
  version: 2,
  profileId,
  profileRevision: getProfile(profileId).revision,
  inputs: blankResearch,
  evidence: blankEvidence,
  draft: null,
  history: [],
  ignoredFindings: [],
  name: '',
});

export const lessonStatusLabels: Record<LessonStatus, string> = { done: '계획대로 실행', changed: '바꿔서 실행', skipped: '실행하지 못함' };

export const blankProject = newProject(profile.id);

export function tidy(text: string) {
  return text.trim().replace(/\s+/g, ' ');
}

export function researchTitle(research: Research) {
  return (
    tidy(research.title) ||
    `초등 ${research.grade || '학년 미정'}${research.grade ? '학년' : ''} ${tidy(research.subject) || '교과'} 수업 실천 연구`
  );
}

export const row = (id: string, title: string, paragraphs: string[], table?: DataTable, missing = false): Section => ({
  id,
  title,
  paragraphs,
  table,
  missing,
});

/** Fingerprint of an automatic table, or of its absence. */
export const tableBasis = (table?: DataTable) => (table ? sectionBasis({ paragraphs: [], table }) : 'none');
