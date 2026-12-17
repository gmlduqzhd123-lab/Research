import type { DataTable, Kind, Lesson, Metric, Reference, Research } from './research';
import { scanText } from './identity';
import { planPhrases, sectionBasis } from './wording';

/**
 * Working with Claude by files. The app writes an AI work folder (instructions, the project as JSON
 * and the photos the teacher cleared), Claude writes `ai-suggestions.json` beside them, and the app
 * reads that file back and lets the teacher pick what to take. This module holds the shapes and the
 * checks; the app, the folder's check tool and the MCP server all use it, so a suggestion is judged
 * the same way everywhere.
 */
export const aiRequestKind = 'research-studio-ai-request';
export const aiSuggestionsKind = 'research-studio-ai-suggestions';
export const aiFiles = {
  guide: 'CLAUDE.md',
  request: 'project.json',
  suggestions: 'ai-suggestions.json',
  readme: '읽어 주세요.txt',
  checker: 'tools/research-studio-check.mjs',
  server: 'tools/research-studio-mcp.mjs',
} as const;
export const aiReviewer = 'Claude(AI)';
/** The section editor holds at most this many characters, so a suggestion must fit in it. */
export const aiSectionChars = 3200;
export const aiLimits = { sections: 12, paragraphs: 50, reason: 500, captions: 24, caption: 200, notes: 100, note: 2000 } as const;

/** A section as the AI sees it. `base` fingerprints the text it was given, and comes back with the suggestion. */
export type AiSection = { id: string; title: string; paragraphs: string[]; table?: DataTable; edited: boolean; base: string };
export type AiPhoto = { id: string; file: string; lessonId: string; lesson: string; caption: string; takenAt: string };
export type AiRequest = {
  kind: typeof aiRequestKind;
  version: 1;
  id: string;
  createdAt: string;
  profileId: string;
  contest: {
    title: string;
    edition: string;
    track: string;
    labels: Record<Kind, string>;
    pageLimit?: { kind: Kind; pages: number; appendix: boolean; basis: string };
    aiUse: { confirmed: boolean; text: string; basis: string };
    criteriaSource: string;
    criteria: { title: string; points?: number; plan: string; report: string }[];
    requirements: { label: string; detail: string }[];
    guides?: { design: string; action: string; evidence: string; notes: string };
    sources: { title: string; url: string; type: 'official' | 'reference' }[];
  };
  inputs: Research;
  evidence: { lessons: Lesson[]; metrics: Metric[]; references: Reference[]; photos: AiPhoto[] };
  documents: Record<Kind, AiSection[]>;
};
export type AiSectionSuggestion = { kind: Kind; id: string; base?: string; paragraphs: string[]; reason?: string };
export type AiCaption = { photoId: string; caption: string; reason?: string };
export type AiNote = { kind: Kind; sectionId: string; text: string };
export type AiSuggestions = {
  kind: typeof aiSuggestionsKind;
  version: 1;
  requestId: string;
  profileId: string;
  createdAt: string;
  sections: AiSectionSuggestion[];
  captions: AiCaption[];
  notes: AiNote[];
};

/** What a suggestion is checked against: the request in the folder, or the project open in the app. */
export type AiSource = {
  requestId?: string;
  profileId: string;
  labels: Record<Kind, string>;
  documents: Record<Kind, AiSection[]>;
  photos: { id: string; caption: string }[];
  /** Every text the suggestion may take numbers from. */
  facts: string;
};
export type AiIssue = { level: 'error' | 'warn'; where: string; message: string };
export type AiSectionCheck = {
  suggestion: AiSectionSuggestion;
  current: AiSection;
  where: string;
  unchanged: boolean;
  changedSince: boolean;
  unknownNumbers: string[];
  planWording: string[];
  identity: { level: 'high' | 'caution'; match: string }[];
};

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const isKind = (value: unknown): value is Kind => value === 'plan' || value === 'report';
const text = (value: unknown, max: number) => typeof value === 'string' && value.length <= max;

/**
 * Reads a suggestion file. `null` means the text is another kind of file. Errors name the place in
 * the file, so Claude can fix them when the check tool reports them.
 */
export function readAiSuggestions(source: string): { matched: boolean; suggestions: AiSuggestions | null; errors: string[] } {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    return { matched: false, suggestions: null, errors: ['JSON 형식이 아닙니다. 쉼표·따옴표·괄호를 확인하세요.'] };
  }
  if (!record(value) || value.kind !== aiSuggestionsKind)
    return { matched: false, suggestions: null, errors: [`kind가 "${aiSuggestionsKind}"인 AI 제안 파일이 아닙니다.`] };
  const errors: string[] = [];
  if (value.version !== 1) errors.push('version은 1이어야 합니다.');
  // The same limits a colleague's review has, since notes are kept as one.
  if (!text(value.requestId, 80) || !value.requestId) errors.push('requestId에 project.json의 id를 그대로 적으세요.');
  if (!text(value.profileId, 100) || !value.profileId) errors.push('profileId에 project.json의 profileId를 그대로 적으세요.');
  if (!text(value.createdAt, 40) || !value.createdAt)
    errors.push('createdAt에 제안을 만든 시각을 ISO 8601 형식(예: 2026-12-15T10:00:00Z)으로 적으세요.');
  const list = (key: string, max: number) => {
    const items = value[key] ?? [];
    if (!Array.isArray(items)) {
      errors.push(`${key}는 배열이어야 합니다.`);
      return [];
    }
    if (items.length > max) errors.push(`${key}는 ${max}개까지 넣을 수 있습니다.`);
    return items.slice(0, max) as unknown[];
  };
  const sections: AiSectionSuggestion[] = [];
  list('sections', aiLimits.sections).forEach((item, i) => {
    const at = `sections[${i}]`;
    if (!record(item) || !isKind(item.kind) || !text(item.id, 40)) {
      errors.push(`${at}: kind('plan' 또는 'report')와 id를 project.json의 절에서 그대로 적으세요.`);
      return;
    }
    const paragraphs = item.paragraphs;
    if (
      !Array.isArray(paragraphs) ||
      !paragraphs.length ||
      paragraphs.length > aiLimits.paragraphs ||
      !paragraphs.every(paragraph => typeof paragraph === 'string' && paragraph.trim() && paragraph.length <= 4000)
    ) {
      errors.push(`${at}: paragraphs는 빈 문자열이 없는 문단 배열(1~${aiLimits.paragraphs}개)이어야 합니다.`);
      return;
    }
    if ((paragraphs as string[]).some(paragraph => /\n\s*\n/.test(paragraph))) {
      errors.push(`${at}: 한 문단 안에 빈 줄을 넣지 말고 문단을 나눠 배열에 넣으세요.`);
      return;
    }
    if ((paragraphs as string[]).join('\n\n').length > aiSectionChars) {
      errors.push(`${at}: 한 절은 ${aiSectionChars.toLocaleString('ko-KR')}자(문단 사이 빈 줄 포함) 이내여야 앱에서 편집할 수 있습니다.`);
      return;
    }
    if (item.base !== undefined && !text(item.base, 40)) {
      errors.push(`${at}: base는 project.json의 값을 그대로 적으세요.`);
      return;
    }
    if (item.reason !== undefined && !text(item.reason, aiLimits.reason)) {
      errors.push(`${at}: reason은 ${aiLimits.reason}자 이내로 적으세요.`);
      return;
    }
    sections.push({
      kind: item.kind,
      id: item.id as string,
      paragraphs: (paragraphs as string[]).map(paragraph => paragraph.trim()),
      ...(item.base ? { base: item.base as string } : {}),
      ...(item.reason ? { reason: (item.reason as string).trim() } : {}),
    });
  });
  const captions: AiCaption[] = [];
  list('captions', aiLimits.captions).forEach((item, i) => {
    if (
      !record(item) ||
      !text(item.photoId, 100) ||
      typeof item.caption !== 'string' ||
      !item.caption.trim() ||
      item.caption.trim().length > aiLimits.caption ||
      (item.reason !== undefined && !text(item.reason, aiLimits.reason))
    ) {
      errors.push(`captions[${i}]: photoId와 ${aiLimits.caption}자 이내의 caption을 적으세요.`);
      return;
    }
    captions.push({
      photoId: item.photoId as string,
      caption: item.caption.trim(),
      ...(item.reason ? { reason: (item.reason as string).trim() } : {}),
    });
  });
  const notes: AiNote[] = [];
  list('notes', aiLimits.notes).forEach((item, i) => {
    if (
      !record(item) ||
      !isKind(item.kind) ||
      !text(item.sectionId, 40) ||
      typeof item.text !== 'string' ||
      !item.text.trim() ||
      item.text.length > aiLimits.note
    ) {
      errors.push(`notes[${i}]: kind, sectionId와 ${aiLimits.note}자 이내의 text를 적으세요.`);
      return;
    }
    notes.push({ kind: item.kind, sectionId: item.sectionId as string, text: item.text.trim() });
  });
  if (!errors.length && !sections.length && !captions.length && !notes.length)
    errors.push('sections, captions, notes 가운데 하나 이상을 채우세요.');
  return {
    matched: true,
    errors,
    suggestions: errors.length
      ? null
      : {
          kind: aiSuggestionsKind,
          version: 1,
          requestId: value.requestId as string,
          profileId: value.profileId as string,
          createdAt: value.createdAt as string,
          sections,
          captions,
          notes,
        },
  };
}

/** Numbers as written in a text, normalised so 08, 8 and 8.0 match. */
export function numbersIn(source: string) {
  const found = new Set<string>();
  for (const match of source.match(/\d[\d,]*(?:\.\d+)?/g) ?? []) {
    const value = Number(match.replace(/,/g, ''));
    if (Number.isFinite(value)) found.add(String(value));
  }
  return found;
}

/**
 * Numbers in a suggestion that appear nowhere in the teacher's data. Small whole numbers (counts of
 * steps, groups and the like) pass, so this flags made-up scores, percentages and sizes, not every digit.
 */
export function unknownNumbers(suggested: string, facts: string | Set<string>) {
  const known = typeof facts === 'string' ? numbersIn(facts) : facts;
  return [...numbersIn(suggested)].filter(value => !known.has(value) && !(Number.isInteger(Number(value)) && Number(value) <= 10));
}

export function sourceFromRequest(request: AiRequest): AiSource {
  return {
    requestId: request.id,
    profileId: request.profileId,
    labels: request.contest.labels,
    documents: request.documents,
    photos: request.evidence.photos.map(photo => ({ id: photo.id, caption: photo.caption })),
    facts: JSON.stringify([request.inputs, request.evidence, request.documents, request.contest.pageLimit ?? null]),
  };
}

/** Reads project.json; the check tool and the MCP server use it. */
export function readAiRequest(source: string): AiRequest {
  const value: unknown = JSON.parse(source);
  if (
    !record(value) ||
    value.kind !== aiRequestKind ||
    value.version !== 1 ||
    typeof value.id !== 'string' ||
    !record(value.documents) ||
    !record(value.evidence) ||
    !record(value.contest)
  ) {
    throw new Error('project.json이 연구대회 작업실의 AI 작업 파일이 아닙니다. 앱에서 AI 작업 폴더를 다시 만들어 주세요.');
  }
  return value as unknown as AiRequest;
}

/**
 * Checks suggestions against what they were made from. `strict` is for the folder's check tool: the
 * request is the source, so a wrong id or base is Claude's mistake and blocks the file. In the app the
 * project may have moved on since the folder was made, which is a warning the teacher reads instead.
 */
export function checkAiSuggestions(source: AiSource, suggestions: AiSuggestions, strict = false) {
  const issues: AiIssue[] = [];
  const known = numbersIn(source.facts);
  const checks: AiSectionCheck[] = [];
  if (suggestions.profileId !== source.profileId)
    issues.push({ level: 'error', where: 'profileId', message: '다른 대회 프로젝트의 제안입니다.' });
  if (source.requestId && suggestions.requestId !== source.requestId) {
    issues.push({
      level: strict ? 'error' : 'warn',
      where: 'requestId',
      message: strict
        ? 'requestId는 project.json의 id를 그대로 적으세요.'
        : '가장 최근에 만든 AI 작업 폴더가 아닌 이전 폴더에 대한 제안입니다. 그 뒤에 고친 내용과 겹치지 않는지 확인하세요.',
    });
  }
  const seen = new Set<string>();
  suggestions.sections.forEach((suggestion, i) => {
    const current = source.documents[suggestion.kind]?.find(item => item.id === suggestion.id);
    if (!current) {
      issues.push({
        level: 'error',
        where: `sections[${i}]`,
        message: `${suggestion.kind} 문서에 ‘${suggestion.id}’ 절이 없습니다. project.json의 documents에 있는 id를 쓰세요.`,
      });
      return;
    }
    const where = `${source.labels[suggestion.kind]} · ${current.title}`;
    const key = `${suggestion.kind}:${suggestion.id}`;
    if (seen.has(key)) {
      issues.push({ level: 'error', where, message: '같은 절을 두 번 제안했습니다. 하나로 합치세요.' });
      return;
    }
    seen.add(key);
    const joined = suggestion.paragraphs.join('\n');
    const unchanged = JSON.stringify(suggestion.paragraphs) === JSON.stringify(current.paragraphs);
    const changedSince = Boolean(suggestion.base) && suggestion.base !== current.base;
    if (strict && !suggestion.base)
      issues.push({ level: 'error', where, message: 'base에 project.json의 이 절 base 값을 그대로 적으세요.' });
    if (changedSince)
      issues.push({
        level: strict ? 'error' : 'warn',
        where,
        message: strict
          ? 'base가 project.json의 값과 다릅니다. 그대로 복사하세요.'
          : 'AI 작업 폴더를 만든 뒤 이 절이 바뀌었습니다. 지금 문장을 덮어씁니다.',
      });
    if (unchanged) issues.push({ level: 'warn', where, message: '지금 문장과 같습니다. 바꿀 것이 없으면 이 절은 빼세요.' });
    const numbers = unknownNumbers(joined, known);
    if (numbers.length)
      issues.push({
        level: 'warn',
        where,
        message: `자료에 없는 숫자: ${numbers.join(', ')}. 지우거나, 자료로 계산한 값이면 reason에 계산식을 적으세요.`,
      });
    const wording = suggestion.kind === 'report' ? [...new Set(joined.match(planPhrases) ?? [])] : [];
    if (wording.length)
      issues.push({
        level: 'warn',
        where,
        message: `보고서에 계획 표현이 있습니다: ${wording.join(', ')}. 실행한 사실은 과거형으로 쓰세요.`,
      });
    const identity = scanText(joined).map(item => ({ level: item.level, match: item.match }));
    identity
      .filter(item => !current.paragraphs.join('\n').includes(item.match))
      .forEach(item =>
        issues.push({
          level: item.level === 'high' ? 'error' : 'warn',
          where,
          message: `${item.level === 'high' ? '식별 정보' : '식별 정보일 수 있는 표현'}: ‘${item.match}’. 학생·학교·지역을 알 수 있는 말은 쓰지 마세요.`,
        }),
      );
    checks.push({ suggestion, current, where, unchanged, changedSince, unknownNumbers: numbers, planWording: wording, identity });
  });
  const captions = new Set<string>();
  suggestions.captions.forEach((caption, i) => {
    const photo = source.photos.find(item => item.id === caption.photoId);
    if (!photo) {
      issues.push({ level: 'error', where: `captions[${i}]`, message: '보낸 사진 목록에 없는 photoId입니다.' });
      return;
    }
    if (captions.has(caption.photoId))
      issues.push({ level: 'error', where: `captions[${i}]`, message: '같은 사진의 설명을 두 번 제안했습니다.' });
    captions.add(caption.photoId);
    scanText(caption.caption).forEach(item =>
      issues.push({
        level: item.level === 'high' ? 'error' : 'warn',
        where: `사진 설명 ${i + 1}`,
        message: `식별 정보일 수 있는 표현: ‘${item.match}’`,
      }),
    );
  });
  suggestions.notes.forEach((note, i) => {
    if (!source.documents[note.kind]?.some(item => item.id === note.sectionId))
      issues.push({ level: 'error', where: `notes[${i}]`, message: `${note.kind} 문서에 ‘${note.sectionId}’ 절이 없습니다.` });
  });
  return { issues, sections: checks };
}

/** The fingerprint a section is sent with; a suggestion carrying another one was made from older text. */
export const aiBase = (section: { paragraphs: string[]; table?: DataTable }) => sectionBasis(section);
