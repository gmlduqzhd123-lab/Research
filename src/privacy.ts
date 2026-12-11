import { researchFieldLabels, type Draft, type Evidence, type Kind, type Research } from './research';

export type FindingLevel = 'high' | 'caution';
export type Finding = {
  type: string;
  level: FindingLevel;
  match: string;
  where: string;
  /** Where the teacher can fix the text. */
  target: { step: 'setup' } | { step: 'evidence' } | { step: 'draft'; kind: Kind; sectionId: string };
};

const regions = [
  '서울특별시', '서울시', '서울', '부산광역시', '부산', '대구광역시', '대구', '인천광역시', '인천', '광주광역시', '광주', '대전광역시', '대전', '울산광역시', '울산',
  '세종특별자치시', '경기도', '강원특별자치도', '강원도', '충청북도', '충북', '충청남도', '충남', '전북특별자치도', '전라북도', '전북', '전라남도', '전남',
  '경상북도', '경북', '경상남도', '경남', '제주특별자치도', '제주도', '제주',
];

// Words that commonly precede “학생” without naming a person.
const notNames = new Set([
  '모든', '대부분', '일부', '많은', '여러', '해당', '가상', '우리', '다른', '전체', '학급', '대상', '참여', '일반', '개별', '다수', '소수', '상위', '하위', '중위',
  '남자', '여자', '저학년', '고학년', '초등', '전학', '신입', '같은', '다문화', '기초', '학습', '부진', '특수', '몇몇', '담임', '이들', '학년', '모둠', '각각',
  '희망', '성인', '선정', '참가', '연구', '실험', '비교', '통제', '관찰', '응답', '결측', '나머지', '절반', '모두', '어느', '어떤', '이런', '그런', '모든반', '초등학교',
]);

const surnames = new Set('김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민나진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉사부'.split(''));
// Endings of modifiers and particles (관련된, 장면과, 정확한 …) rather than given names.
const modifierEndings = new Set('와과의된는을를던적운른한'.split(''));

function looksLikeName(word: string) {
  return surnames.has(word[0]) && !modifierEndings.has(word.at(-1)!) && !notNames.has(word);
}

/** Identifies a finding for the teacher's ‘not identifying’ mark; the same wording anywhere shares it. */
export const findingKey = (finding: Pick<Finding, 'type' | 'match'>) => `${finding.type}|${finding.match}`;

type Rule = { type: string; level: FindingLevel; pattern: RegExp; accept?: (match: RegExpExecArray) => string | null };
const rules: Rule[] = [
  { type: '전화번호', level: 'high', pattern: /(?<!\d)(?:01[016789]|02|0[3-6][1-5]|070)[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g },
  { type: '주민등록번호 형식', level: 'high', pattern: /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[-\s]?[1-8]\d{6}(?!\d)/g },
  { type: '이메일', level: 'high', pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { type: '학교명', level: 'high', pattern: /[가-힣]{1,10}(?:초등학교|중학교|고등학교|유치원|초교)/g, accept: match => notNames.has(match[0].replace(/(초등학교|중학교|고등학교|유치원|초교)$/, '')) || /^(초등학교|중학교|고등학교)$/.test(match[0]) ? null : match[0] },
  { type: '지역명', level: 'caution', pattern: new RegExp(`(?<![가-힣])(?:${regions.join('|')})(?=[^가-힣]|$|[은는이가을를의에도와과시])`, 'g') },
  {
    type: '이름으로 보이는 표현', level: 'caution', pattern: /(?<![가-힣])([가-힣]{2,3})\s?(?:학생|어린이)(?=[이가은는을를의와과도에들]|\s|[,.)]|$)/g,
    accept: match => looksLikeName(match[1]) ? match[0] : null,
  },
];

export function scanText(text: string) {
  const found: { type: string; level: FindingLevel; match: string }[] = [];
  for (const rule of rules) {
    rule.pattern.lastIndex = 0;
    for (let match = rule.pattern.exec(text); match; match = rule.pattern.exec(text)) {
      const value = rule.accept ? rule.accept(match) : match[0];
      if (value) found.push({ type: rule.type, level: rule.level, match: value.trim() });
    }
  }
  return found;
}

const scannedInputs: (keyof Research)[] = ['title', 'subject', 'baseline', 'goal', 'unit', 'period'];

/** Looks for identifying details in every text the teacher can export. Matches are hints, not verdicts. */
export function scanProject(inputs: Research, evidence: Evidence, draft: Draft | null, labels: Record<Kind, string>): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const add = (text: string, where: string, target: Finding['target']) => {
    for (const item of scanText(text)) {
      const key = `${item.type}|${item.match}|${where}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({ ...item, where, target });
    }
  };
  for (const key of scannedInputs) add(inputs[key], `연구 정보 · ${researchFieldLabels[key]}`, { step: 'setup' });
  evidence.lessons.forEach((lesson, index) => add([lesson.activity, lesson.observation, lesson.note].join('\n'), `실행 기록 ${index + 1}`, { step: 'evidence' }));
  evidence.metrics.forEach((metric, index) => add([metric.label, metric.missing].join('\n'), `사전·사후 집계 ${index + 1}`, { step: 'evidence' }));
  if (draft) {
    for (const kind of ['plan', 'report'] as const) {
      draft[kind].forEach((section, index) => {
        const tableText = section.table ? [section.table.title, ...section.table.rows.flat()].join('\n') : '';
        add([section.title, ...section.paragraphs, tableText].join('\n'), `${labels[kind]} · ${index + 1}. ${section.title}`, { step: 'draft', kind, sectionId: section.id });
      });
    }
  }
  return findings.sort((a, b) => (a.level === b.level ? 0 : a.level === 'high' ? -1 : 1));
}
