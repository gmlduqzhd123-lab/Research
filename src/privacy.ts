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

// 시·군·구 names. With their suffix (순천시, 진도군, 강남구) they are always flagged.
const cities = ('수원 성남 의정부 안양 부천 광명 평택 동두천 안산 고양 과천 구리 남양주 오산 시흥 군포 의왕 하남 용인 파주 이천 안성 김포 화성 양주 포천 여주 '
  + '춘천 원주 강릉 동해 태백 속초 삼척 청주 충주 제천 천안 공주 보령 아산 서산 논산 계룡 당진 전주 군산 익산 정읍 남원 김제 '
  + '목포 여수 순천 나주 광양 포항 경주 김천 안동 구미 영주 영천 상주 문경 경산 창원 진주 통영 사천 김해 밀양 거제 양산 서귀포').split(' ');
const counties = ('기장 달성 군위 강화 옹진 울주 연천 가평 양평 홍천 횡성 영월 평창 정선 철원 화천 양구 인제 고성 양양 보은 옥천 영동 증평 진천 괴산 음성 단양 '
  + '금산 부여 서천 청양 홍성 예산 태안 완주 진안 무주 장수 임실 순창 고창 부안 담양 곡성 구례 고흥 보성 화순 장흥 강진 해남 영암 무안 함평 영광 장성 완도 진도 신안 '
  + '의성 청송 영양 영덕 청도 고령 성주 칠곡 예천 봉화 울진 울릉 의령 함안 창녕 남해 하동 산청 함양 거창 합천').split(' ');
// 자치구 except 중구·동구·서구·남구·북구, which read as ordinary words (서구 문화).
const districts = ('종로 용산 성동 광진 동대문 중랑 성북 강북 도봉 노원 은평 서대문 마포 양천 강서 구로 금천 영등포 동작 관악 서초 강남 송파 강동 '
  + '영도 부산진 동래 해운대 사하 금정 연제 수영 사상 수성 달서 미추홀 연수 남동 부평 계양 광산 유성 대덕').split(' ');
// Without a suffix only names that are not also common words (not 고양이, 진도, 경주, 원주율, 용인, 함양) are flagged.
const bareRegions = ('수원 성남 의정부 안양 부천 광명 평택 동두천 안산 과천 남양주 시흥 군포 의왕 하남 파주 김포 포천 춘천 강릉 속초 삼척 청주 충주 제천 천안 아산 서산 논산 당진 '
  + '군산 익산 정읍 남원 김제 목포 여수 순천 나주 광양 포항 김천 안동 문경 경산 창원 통영 김해 밀양 거제 서귀포 '
  + '담양 곡성 구례 고흥 화순 해남 영암 함평 완도 신안 울릉 해운대 강남 송파 노원 마포 영등포 일산').split(' ');
const localRegion = new RegExp(`(?<![가-힣])(?:(?:${cities.join('|')})시|(?:${counties.join('|')})군|(?:${districts.join('|')})구)(?=[^가-힣]|$|[은는이가을를의에도와과])`, 'g');
// A bare name is followed only by a particle that cannot make another word (순천에서, 여수의).
const bareRegion = new RegExp(`(?<![가-힣])(?:${bareRegions.join('|')})(?=[^가-힣]|$|[은는의에도와과]|지역)`, 'g');

// Words that commonly precede “학생” without naming a person.
const notNames = new Set([
  '모든', '대부분', '일부', '많은', '여러', '해당', '가상', '우리', '다른', '전체', '학급', '대상', '참여', '일반', '개별', '다수', '소수', '상위', '하위', '중위',
  '남자', '여자', '저학년', '고학년', '초등', '전학', '신입', '같은', '다문화', '기초', '학습', '부진', '특수', '몇몇', '담임', '이들', '학년', '모둠', '각각',
  '희망', '성인', '선정', '지역', '도시', '농촌', '어촌', '참가', '연구', '실험', '비교', '통제', '관찰', '응답', '결측', '나머지', '절반', '모두', '어느', '어떤', '이런', '그런', '모든반', '초등학교',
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
  { type: '지역명', level: 'caution', pattern: localRegion },
  { type: '지역명', level: 'caution', pattern: bareRegion },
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

const scannedInputs: (keyof Research)[] = ['title', 'subject', 'baseline', 'goal', 'unit', 'period', 'standards', 'terms', 'method'];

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
  for (const key of scannedInputs) add(inputs[key] ?? '', `연구 정보 · ${researchFieldLabels[key]}`, { step: 'setup' });
  evidence.lessons.forEach((lesson, index) => add([lesson.activity, lesson.observation, lesson.note].join('\n'), `실행 기록 ${index + 1}`, { step: 'evidence' }));
  evidence.metrics.forEach((metric, index) => add([metric.label, metric.missing].join('\n'), `사전·사후 집계 ${index + 1}`, { step: 'evidence' }));
  (evidence.references ?? []).forEach((reference, index) => add([reference.title, reference.source, reference.note].join('\n'), `참고문헌 ${index + 1}`, { step: 'evidence' }));
  (evidence.photos ?? []).forEach((photo, index) => add(photo.caption, `수업 사진 ${index + 1} 설명`, { step: 'evidence' }));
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
