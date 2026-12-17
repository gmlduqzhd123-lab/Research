import { subjectOptions } from './content';
import { planPhrases, type Reference, type Research } from './research';

/** One paragraph of a plan, or one table row with its cells. */
export type PlanLine = { text: string; cells?: string[] };

const entities: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name: string) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return entities[name] ?? whole;
  });
const squeeze = (text: string) => text.replace(/\s+/g, ' ').trim();

const vocabulary = {
  hwpx: { text: 't', paragraph: 'p', table: 'tbl', row: 'tr', cell: 'tc', breaks: ['tab', 'lineBreak'], skip: ['header', 'footer'] },
  docx: { text: 't', paragraph: 'p', table: 'tbl', row: 'tr', cell: 'tc', breaks: ['tab', 'br', 'cr'], skip: [] as string[] },
};

/**
 * Paragraphs and table rows of a document body, in reading order. Running heads and page numbers
 * are left out; a table inside a table cell reads as text of that cell.
 */
export function documentLines(xml: string, format: 'hwpx' | 'docx'): PlanLine[] {
  const words = vocabulary[format];
  const lines: PlanLine[] = [];
  let paragraph = '';
  let inText = false;
  let skip = 0;
  let tables = 0;
  let row: string[] | null = null;
  let cell: string[] | null = null;
  const flush = () => {
    const text = squeeze(paragraph);
    paragraph = '';
    if (!text) return;
    if (cell && tables > 0) cell.push(text);
    else lines.push({ text });
  };
  for (const match of xml.matchAll(/<(\/?)(?:[\w-]+:)?([\w-]+)[^>]*?(\/?)>|([^<]+)/g)) {
    const [, closing, name, selfClosing, content] = match;
    if (content !== undefined) {
      if (inText && !skip) paragraph += decode(content);
      continue;
    }
    if (words.skip.includes(name)) {
      if (!selfClosing) skip += closing ? -1 : 1;
      continue;
    }
    if (skip) continue;
    if (name === words.text) {
      inText = !closing && !selfClosing;
      continue;
    }
    if (words.breaks.includes(name)) {
      paragraph += ' ';
      continue;
    }
    if (name === words.paragraph && closing) {
      flush();
      continue;
    }
    if (name === words.table) {
      if (!closing) {
        flush();
        tables += 1;
      } else tables = Math.max(0, tables - 1);
      continue;
    }
    // Rows and cells of a nested table belong to the outer cell.
    if (tables !== 1) continue;
    if (name === words.row) {
      if (!closing) row = [];
      else if (row) {
        if (row.some(Boolean)) lines.push({ text: row.filter(Boolean).join(' | '), cells: row });
        row = null;
      }
    } else if (name === words.cell) {
      if (!closing) cell = [];
      else if (cell) {
        flush();
        row?.push(squeeze(cell.join(' ')));
        cell = null;
      }
    }
  }
  flush();
  return lines;
}

/** Pasted text, one paragraph a line; tab-separated lines (copied from a table) keep their cells. */
export function textLines(text: string): PlanLine[] {
  return text
    .split(/\r?\n/)
    .map(line => {
      const cells = line.split('\t').map(squeeze);
      return cells.length > 1 && cells.filter(Boolean).length > 1
        ? { text: cells.filter(Boolean).join(' | '), cells }
        : { text: squeeze(line) };
    })
    .filter(line => line.text);
}

export type PlanField =
  'title' | 'subject' | 'grade' | 'count' | 'unit' | 'period' | 'baseline' | 'goal' | 'method' | 'standards' | 'terms';
export type PlanFinding = { key: PlanField; value: string; source: string };
export type PlanReading = { findings: PlanFinding[]; references: { items: Omit<Reference, 'id'>[]; source: string } | null; lines: number };

type Topic = 'need' | 'goal' | 'question' | 'method' | 'terms' | 'standards' | 'references' | 'other';
const topics: [Topic, RegExp][] = [
  ['references', /참고\s*문헌|참고\s*자료|인용\s*문헌/],
  ['terms', /용어/],
  ['standards', /성취\s*기준/],
  ['need', /필요성|문제\s*제기|연구\s*동기|실태|출발점/],
  ['question', /연구\s*(?:문제|질문|과제)/],
  ['goal', /목적|목표/],
  ['other', /기대|예상|결론|제언|검증|평가|일정|부록|목차|차례|요약|선행\s*연구|이론적\s*배경|이론\s*탐색/],
  ['method', /방법|절차|설계|실행\s*계획|운영\s*계획|실천\s*계획|추진\s*계획|실천\s*과제|연구\s*대상|범위/],
];
// Ⅰ. / 1. / 제1장 open a chapter; 가. / (1) / 1) open a part inside one. In a plan with Roman
// chapters, 1. opens a part.
const romanChapter = /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]{1,4}\s*[.．]|제\s*\d{1,2}\s*장)\s*(\S.{0,38})$/;
const arabicChapter = /^(?:\d{1,2}\s*[.．]|제\s*\d{1,2}\s*장)\s*(\S.{0,38})$/;
const subLevel = /^(?:[가-하]\s*[.．)]|\(\s*\d{1,2}\s*\)|\d{1,2}\s*[.．)]|[①-⑳])\s*(\S.{0,38})$/;
const bare = /^(?:연구의?\s*)?(?:필요성|목적|목표|방법|용어\s*정의|참고\s*문헌|성취\s*기준)$/;
const topicOf = (heading: string) => topics.find(([, pattern]) => pattern.test(heading))?.[0];

/** Cuts text to `max` characters, at the end of a sentence when there is one in the last fifth. */
function clip(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = Math.max(cut.lastIndexOf('다.'), cut.lastIndexOf('. '), cut.lastIndexOf('\n'));
  return (end > max * 0.8 ? cut.slice(0, end + (cut[end] === '다' ? 2 : 1)) : cut).trim();
}

const labelValue = (lines: readonly PlanLine[], label: RegExp): { value: string; source: string } | null => {
  for (const [index, line] of lines.entries()) {
    if (line.cells) {
      for (let i = 0; i + 1 < line.cells.length; i += 1) {
        const name = line.cells[i].replace(/\s/g, '');
        if (name.length <= 12 && label.test(name) && squeeze(line.cells[i + 1]))
          return { value: squeeze(line.cells[i + 1]), source: `표의 ‘${squeeze(line.cells[i])}’ 칸` };
      }
      continue;
    }
    const match = /^[\s○●□■◦·•▪-]*([^:：]{1,14})\s*[:：]\s*(.+)$/.exec(line.text);
    if (match && label.test(match[1].replace(/\s/g, '')))
      return { value: squeeze(match[2]), source: `${index + 1}번째 줄 ‘${squeeze(match[1])}’` };
  }
  return null;
};

/** Plan wording (“~할 것이다”) in text taken from a plan; the report check marks the same wording. */
export const futurePhrases = (text: string) => text.match(planPhrases) ?? [];

function parseReference(line: string): Omit<Reference, 'id'> {
  const text = line.replace(/^\s*(?:\d{1,2}[.)]|[-•·]|\[\d{1,2}\])\s*/, '').trim();
  const match = /^(.+?)\s*\(\s*(\d{4}[a-z]?|n\.d\.)\s*\)\s*[.,]?\s*(.+)$/.exec(text);
  if (!match) return { author: '', year: '', title: text.slice(0, 300), source: '', note: '' };
  const [, author, year, rest] = match;
  const end = rest.search(/[.。]\s/);
  return {
    author: author.slice(0, 120),
    year: year.slice(0, 10),
    title: (end > 0 ? rest.slice(0, end) : rest).replace(/[.。]$/, '').slice(0, 300),
    source:
      end > 0
        ? rest
            .slice(end + 1)
            .trim()
            .replace(/[.。]$/, '')
            .slice(0, 300)
        : '',
    note: '',
  };
}

/**
 * Finds the parts of a plan the app asks for: the title, subject, grade, class size, unit and period
 * from labelled lines or table cells, and the need, aims, method, terms, standards and references
 * from the paragraphs under their headings. Every value says where in the plan it came from.
 */
export function readPlan(lines: readonly PlanLine[]): PlanReading {
  const findings: PlanFinding[] = [];
  const add = (key: PlanField, value: string, source: string) => {
    if (value.trim() && !findings.some(item => item.key === key)) findings.push({ key, value: value.trim(), source });
  };

  // Sections by heading. A chapter heading with no known topic ends the section before it.
  const bodies = new Map<Topic, { heading: string; lines: string[] }>();
  let current: { topic: Topic; heading: string; lines: string[] } | null = null;
  const topLevel = lines.some(line => /^[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]{1,4}\s*[.．]/.test(line.text)) ? romanChapter : arabicChapter;
  for (const line of lines) {
    const top = topLevel.exec(line.text);
    const sub = subLevel.exec(line.text);
    const heading = line.cells ? null : (top?.[1] ?? sub?.[1] ?? (bare.test(line.text.replace(/\s+/g, ' ')) ? line.text : null));
    const topic = heading ? topicOf(heading) : undefined;
    if (heading && (topic || top)) {
      const chosen = topic ?? 'other';
      // A heading on the topic of the section it is in continues that section.
      if (current && chosen === current.topic) {
        current.lines.push(line.text);
        continue;
      }
      current = { topic: chosen, heading: squeeze(heading), lines: [] };
      // The contents page names the same headings with nothing under them; the body's section wins.
      if (!bodies.get(chosen)?.lines.length) bodies.set(chosen, current);
      continue;
    }
    if (current && bodies.get(current.topic) === current) current.lines.push(line.cells ? `\t${line.cells.join('\t')}` : line.text);
  }
  const body = (topic: Topic) => {
    const section = bodies.get(topic);
    const text = section?.lines
      .filter(item => !item.startsWith('\t'))
      .map(item => item.replace(subLevel, '$1'))
      .join('\n')
      .trim();
    return section && text
      ? { text, source: `‘${section.heading}’ 아래 ${section.lines.filter(item => !item.startsWith('\t')).length}문단` }
      : null;
  };

  const title = labelValue(lines, /^(?:연구)?(?:주제|주제명|과제명|연구명|제목|연구제목)$/);
  if (title) add('title', clip(title.value, 120), title.source);
  else {
    // The title is usually the first plain line of the cover after the document name.
    const plain = (line: PlanLine) =>
      !line.cells &&
      line.text.length >= 8 &&
      line.text.length <= 120 &&
      !romanChapter.test(line.text) &&
      !arabicChapter.test(line.text) &&
      !/[/:：·|]/.test(line.text) &&
      !/(?:계획서|보고서|요약서|설명서|차례|목차|양식)$|^\d|[다요]\.$/.test(line.text);
    const firstHeading = lines.findIndex(line => romanChapter.test(line.text) || arabicChapter.test(line.text) || bare.test(line.text));
    const cover = firstHeading < 0 ? lines : lines.slice(0, firstHeading);
    const candidate =
      cover.slice(0, 6).find(plain) ??
      cover.slice(0, 15).find(line => plain(line) && /연구|수업|통한|활용|신장|향상|기르기|프로그램/.test(line.text));
    if (candidate) add('title', candidate.text, `${lines.indexOf(candidate) + 1}번째 줄(제목으로 보이는 줄)`);
  }

  const subjectField = labelValue(lines, /^(?:교과|과목|교과목|교과영역|분과|분야|출품분과|적용교과)$/);
  const findSubject = (text: string) => [...subjectOptions].sort((a, b) => b.length - a.length).find(subject => text.includes(subject));
  const known = subjectField && findSubject(subjectField.value);
  if (subjectField) add('subject', known ?? subjectField.value.slice(0, 48), subjectField.source);
  else {
    // A cover line such as “초등 5학년 / 국어 / 24명” names the subject as one of its parts.
    const coverLine = lines.slice(0, 10).find(line => line.text.split(/[/|·]/).some(part => subjectOptions.includes(part.trim())));
    const fromTitle = findings.find(item => item.key === 'title');
    const subject = coverLine
      ? coverLine.text
          .split(/[/|·]/)
          .map(part => part.trim())
          .find(part => subjectOptions.includes(part))
      : fromTitle && findSubject(fromTitle.value);
    if (subject) add('subject', subject, coverLine ? `${lines.indexOf(coverLine) + 1}번째 줄` : '연구 제목의 교과명');
  }

  const target = labelValue(lines, /^(?:연구)?(?:대상|대상학년|학년|대상학생)$/);
  const targetLine = target
    ? { text: target.value, source: target.source }
    : (() => {
        const line = lines.find(item => /대상/.test(item.text) && /[1-6]\s*학년/.test(item.text));
        if (line) return { text: line.text, source: `${lines.indexOf(line) + 1}번째 줄(연구 대상)` };
        // Otherwise a cover line such as “초등 5학년 / 국어 / 24명”.
        const cover = lines.slice(0, 10).find(item => /[1-6]\s*학년/.test(item.text) && item.text.length <= 80);
        return cover ? { text: cover.text, source: `${lines.indexOf(cover) + 1}번째 줄` } : null;
      })();
  if (targetLine) {
    const grade = /([1-6])\s*학년/.exec(targetLine.text);
    if (grade) add('grade', grade[1], targetLine.source);
    const count = /([1-9]\d{0,2})\s*명/.exec(targetLine.text);
    if (count) add('count', count[1], targetLine.source);
  }

  const unit = labelValue(lines, /^(?:적용)?단원(?:명)?$/);
  if (unit) add('unit', clip(unit.value, 80), unit.source);
  const period = labelValue(lines, /^(?:연구|운영|적용|실천)?기간$/);
  if (period) add('period', clip(period.value, 80), period.source);

  const need = body('need');
  if (need) add('baseline', clip(need.text, 1000), need.source);
  const goal = body('goal') ?? body('question');
  if (goal) add('goal', clip(goal.text, 700), goal.source);
  const method = body('method');
  if (method) add('method', clip(method.text, 1500), method.source);
  const terms = body('terms');
  if (terms) add('terms', clip(terms.text, 1000), terms.source);

  const codes = [
    ...new Set(lines.flatMap(line => line.text.match(/\[\d{1,2}[가-힣]{1,4}\d{2}-\d{2}\][^[\n|]{0,160}/g) ?? []).map(squeeze)),
  ];
  if (codes.length) add('standards', clip(codes.join('\n'), 600), `본문의 성취기준 코드 ${codes.length}개`);

  const referenceSection = bodies.get('references');
  const referenceLines =
    referenceSection?.lines.map(item => item.replace(/^\t/, '').replace(/\t/g, ' ')).filter(item => item.trim().length >= 6) ?? [];
  const references = referenceLines.length
    ? { items: referenceLines.slice(0, 20).map(parseReference), source: `‘${referenceSection!.heading}’ 아래 ${referenceLines.length}줄` }
    : null;
  return { findings, references, lines: lines.length };
}

/** Field values as the research form stores them. */
export const findingPatch = (findings: readonly PlanFinding[]): Partial<Research> =>
  Object.fromEntries(findings.map(item => [item.key, item.value]));
