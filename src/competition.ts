export const profile = {
  id: 'elementary-jeonnam-2026-draft-v1',
  revision: '2026-12-07',
  revisionNote: '앱에 처음 기록한 기준',
  title: '수업혁신사례연구대회',
  shortTitle: '수업혁신사례연구대회',
  track: '초등 부문',
  edition: '2026학년도 · 전남 초등 도대회',
  status: '2026 전남 공문 원본 확인 필요',
  submissionStatus: '검토용 · 2026 전남 공식 제출 서식 확인 필요',
  pending: [
    { label: '도대회 시행계획', detail: '참가 자격·접수 일정·제출 경로' },
    { label: '초등 도대회 심사표', detail: '심사 항목·배점·현장실사 방식' },
    { label: '계획서·보고서 제출 서식', detail: '표지·목차·분량·파일 형식·부속 서류' },
  ],
  sources: [
    {
      title: '교육부 「연구대회 관리에 관한 훈령」 제13조',
      detail: '연구대회 공통 규정 · 제566호, 2026. 6. 25. 시행',
      url: 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000281146&chrClsCd=010201',
      recorded: '2026-12-06',
    },
    {
      title: '교육부 훈령 제516호 제13조',
      detail: '2026. 6. 25. 개정 전 조문 · 심사기준 4개 동일',
      url: 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000256972&chrClsCd=010201',
      recorded: '2026-12-06',
    },
    {
      title: '전남교육청 2025학년도 도대회 운영계획',
      detail: '전년도 공고 · 연도 확인용',
      url: 'https://www.jne.go.kr/sse/na/ntt/selectNttInfo.do?mi=781&nttSn=5140219',
      recorded: '2026-12-06',
    },
    {
      title: '전남 유초등교육과 초등교육과정팀 업무 안내',
      detail: '수업혁신사례연구대회 담당 · 061-260-0376',
      url: 'https://www.jne.go.kr/main/jo/jobshare/selectJobShareView.do?deptCd=M&mi=261',
      recorded: '2026-12-06',
    },
    {
      title: '에듀넷 입상작 작성 구조',
      detail: '보고서 작성 사례',
      url: 'https://www.edunet.net/rsrchCnfrncRprt/view/120/89724',
      recorded: '2026-12-06',
      type: 'reference',
    },
  ],
} as const;

export const commonReview = {
  title: '교육부 훈령 제13조에 따른 공통 작성 점검',
  citation: '교육부 「연구대회 관리에 관한 훈령」 제13조 제1항·제2항, 제566호(2026. 6. 25. 시행)',
  criteria: [
    {
      id: 'practice',
      title: '현장 활용과 기여',
      plan: '실천 과제와 일정에서 적용할 활동과 수집할 자료를 연결합니다.',
      report: '실제 수업 운영에서 실행일·활동·관찰을 확인합니다.',
    },
    {
      id: 'method',
      title: '연구방법의 적절성',
      plan: '검증 계획에서 지표·측정 시점·기준·유효 인원을 정합니다.',
      report: '검증과 결과에서 측정 기준과 비교 조건을 확인합니다.',
    },
    {
      id: 'originality',
      title: '연구의 참신성',
      plan: '연구 목적과 질문에서 기존 수업과 달라지는 점을 설명합니다.',
      report: '연구 설계와 방법에서 바꾼 수업 전략과 그 이유를 제시합니다.',
    },
    {
      id: 'sources',
      title: '표절 여부',
      plan: '참고한 자료의 원출처와 사용 범위를 확인합니다.',
      report: '참고 자료와 부록에서 인용·재사용 범위와 출처를 확인합니다.',
    },
  ],
} as const;

type Item = { label: string; detail: string };
type Criterion = { id: string; title: string; points?: number; plan: string; report: string; reportSection?: string };
/** `recorded` is the day the source entered this app, not a claim about when the original was last checked. */
type Source = { title: string; detail: string; url: string; recorded: string; type?: 'official' | 'reference' };
type Chapters = readonly [string, string, string, string, string, string];
export type ContestProfile = {
  id: string;
  /** Bump when rules, chapters or rubric change so saved projects can offer the update. */
  revision: string;
  revisionNote: string;
  title: string;
  shortTitle: string;
  track: string;
  edition: string;
  status: string;
  submissionStatus: string;
  pending: readonly Item[];
  requirements?: readonly Item[];
  requirementsTitle?: string;
  /** Page limit of one document as the official guide states it. `appendix` says whether references and appendices count. */
  pageLimit?: { kind: 'plan' | 'report'; pages: number; appendix: boolean; basis: string };
  /** Summary page limit from the official guide; `figures: false` means tables and figures are not allowed. */
  summaryLimit?: { pages: number; figures: boolean; basis: string };
  exportChecks?: readonly string[];
  /**
   * Generative AI rules quoted from this edition's own guide, with where they stand in it. Left out until
   * that original is checked, and the app then asks the teacher to read the notice instead.
   */
  aiUse?: { rule: string; basis: string };
  sources: readonly Source[];
  review: { title: string; citation: string; criteria: readonly Criterion[] };
  layout?: 'digital' | 'kfta';
  documents?: {
    planLabel: string;
    reportLabel: string;
    summaryLabel?: string;
    summaryHeadings?: readonly [string, string, string, string, string];
    plan: Chapters;
    report: Chapters;
    designGuide: string;
    actionGuide: string;
    evidenceGuide: string;
    notes: string;
  };
};

const gbe = 'https://www.gbe.kr/edupia/cm/cntnts/cntntsView.do?cntntsId=6564&mi=14919';
const file = (key: string) => `https://www.gbe.kr/edupia/cf/fileDownload.do?fileKey=${key}`;
const kfta = (seq: string) => `https://www.kfta.or.kr/usr/wap/detail.do?app=21&seq=${seq}`;
const kftaFile = (seq: string, attachment: string) =>
  `https://www.kfta.or.kr/usr/wap/downloadFile.do?app=18000&seq=${seq}&atchFileSeq=${attachment}&fileSn=0`;
const verified = '2026 전국 요강 확인';
const finalDraft = '검토용 · 제출 전 원본 서식 및 익명화 대조';
const criterion = (id: string, title: string, points: number, plan: string, report: string): Criterion => ({
  id,
  title,
  points,
  plan,
  report,
});

const materials57 = {
  id: 'materials-national-57-2026',
  revision: '2026-12-07',
  revisionNote: '앱에 처음 기록한 기준',
  title: '전국교육자료전',
  shortTitle: '전국교육자료전',
  track: '교육자료 제작 · 초등',
  edition: '2026년도 제57회 · 전국 본선',
  status: verified,
  submissionStatus: finalDraft,
  pending: [],
  layout: 'kfta',
  summaryLimit: { pages: 1, figures: true, basis: '양식 8 요약서 A4 단면 1쪽' },
  aiUse: {
    rule: '추진요강에 생성형 AI 활용에 관한 조항이 없습니다. 설명서의 표절·모작 판단 기준은 요강을 따릅니다.',
    basis: '제57회 추진요강 전문 확인 · 2026-12-13',
  },
  pageLimit: { kind: 'report', pages: 30, appendix: true, basis: '설명서 30쪽 이내(참고문헌·부록 포함), 초과 시 3점 감점' },
  requirements: [
    {
      label: '설명서·요약서',
      detail:
        '양식 7 겉표지, 양식 8 요약서 A4 단면 1쪽. 설명서 30쪽 이내(겉·속표지, 요약서, 목차 제외 / 참고문헌·부록 포함). 초과 3점 감점.',
    },
    { label: '한글 편집 규격', detail: '휴먼명조 11pt, 140%, 들여쓰기 10. A4 좌 25mm, 상·하·우 20mm. 양면 컬러, 좌철·제본.' },
    {
      label: '전국 출품',
      detail: '시·도 1등급 작품. 설명서 8부, 요약서와 게시용지 각 1, 실물 1점, HWP 또는 PDF. 겉표지에만 출품자 인적사항 기재.',
    },
  ],
  sources: [
    { title: '한국교총 제57회 공식 안내', detail: '출품방법·심사기준 및 절차·유의사항', url: kfta('21346'), recorded: '2026-12-06' },
    {
      title: '제57회 추진요강 PDF',
      detail: '6 심사기준, 7 작성방법, 양식 7·8',
      url: kftaFile('270003395147', '270003395146'),
      recorded: '2026-12-06',
    },
    {
      title: '한국교총 교육자료요약서 원본',
      detail: '양식 8 · A4 단면 1쪽',
      url: kftaFile('270003394815', '270003394813'),
      recorded: '2026-12-06',
    },
  ],
  review: {
    title: '전국교육자료전 심사기준 · 100점',
    citation: '한국교총 제57회 추진요강 6·7, 양식 7·8',
    criteria: [
      criterion('purpose', '자료의 적절성', 20, '교육과정과 제작 목적을 연결합니다.', '제작 목적에서 수업과의 연계를 설명합니다.'),
      criterion('originality', '창의성', 20, '기존 자료와 구별되는 설계를 구상합니다.', '설계·제작 과정에 직접 만든 요소를 표시합니다.'),
      criterion('production', '완성도', 20, '매체·재료·제작·안전을 고려합니다.', '구성 및 제작에 규격과 사용 편의를 제시합니다.'),
      criterion('practice', '교육에의 기여도', 20, '수업 적용과 검증을 계획합니다.', '사용 방법과 교육 효과에 실천 근거를 연결합니다.'),
      criterion('transfer', '일반화 가능성', 20, '제작비·보급 조건을 검토합니다.', '보급 조건과 제작 재현 방법을 설명합니다.'),
    ],
  },
  documents: {
    planLabel: '교육자료 제작계획서',
    reportLabel: '교육자료설명서',
    summaryLabel: '교육자료요약서',
    plan: [
      '제작 필요성',
      '제작 목적과 적용 대상',
      '주자료·보조자료 설계',
      '제작과 적용 일정',
      '현장 적용과 검증 계획',
      '예상 효과와 보급 계획',
    ],
    report: ['제작 목적과 적용 대상', '자료의 구성과 제작 방법', '자료의 사용 방법', '교육적 효과', '보급 및 개선 방안', '출처와 부록'],
    designGuide: '주자료와 보조자료의 자료명·수량·재료·규격·제작비를 확정한다. 직접 만든 부분과 외부 자료의 사용 허락을 기록한다.',
    actionGuide: '교사와 학생이 자료를 어떻게 사용하는지 설치, 수업 적용, 정리 순으로 남긴다.',
    evidenceGuide: '실물 또는 화면, 사용 관찰, 교육적 변화와 재제작 비용을 실제 자료로 확인한다.',
    notes: '제작계획서는 준비용입니다. 설명서 겉표지·요약서의 기명 항목과 작품 사진은 공식 원본에서 완성하세요.',
  },
} as const satisfies ContestProfile;

const field70 = {
  id: 'field-national-70-2026',
  revision: '2026-12-07',
  revisionNote: '앱에 처음 기록한 기준',
  title: '전국현장교육연구대회',
  shortTitle: '전국현장교육연구대회',
  track: '교과분과 준비 · 초등',
  edition: '2026년도 제70회 · 전국 본선',
  status: verified,
  submissionStatus: finalDraft,
  pending: [],
  layout: 'kfta',
  summaryLimit: { pages: 1, figures: false, basis: '양식 3 요약서 A4 단면 1쪽, 도표 금지' },
  aiUse: {
    rule: '추진요강에 생성형 AI 활용에 관한 조항이 없습니다. 보고서의 표절·모작 조건은 요강을 따릅니다.',
    basis: '제70회 추진요강 전문 확인 · 2026-12-13',
  },
  pageLimit: { kind: 'report', pages: 50, appendix: true, basis: '본문과 참고문헌·부록 50쪽 이내, 초과 시 3점 감점' },
  requirements: [
    {
      label: '연구보고서·요약서',
      detail:
        '양식 3 요약서 A4 단면 1쪽, 도표 금지. 양식 4 겉표지. 본문과 참고문헌·부록 50쪽 이내(겉·속표지, 요약서, 목차 제외). 초과 3점 감점.',
    },
    { label: '한글 편집 규격', detail: '휴먼명조 11pt, 140%, 들여쓰기 10. A4 좌 25mm, 상·하·우 20mm. 양면 컬러, 좌철·제본.' },
    {
      label: '출품 경로',
      detail:
        '시·도 1·2등급 추천. 전국 보고서는 HWP 또는 PDF. 시·도 1차 계획서는 공식 안내상 5~10쪽 내외 자유 양식, 지역별 세부 기준 확인.',
    },
    { label: '발표심사 별도 10점', detail: '현장성 3·진실성 4·일반화 3. 발표 10분, 질의응답 5분.' },
  ],
  sources: [
    {
      title: '한국교총 제70회 공식 안내',
      detail: '전국 일정·시도 계획서 안내·심사기준·제출 조건',
      url: kfta('21344'),
      recorded: '2026-12-06',
    },
    {
      title: '제70회 추진요강 PDF',
      detail: '6 심사기준, 7 작성의 주안점, 양식 3·4',
      url: kftaFile('270003394896', '270003394895'),
      recorded: '2026-12-06',
    },
    {
      title: '한국교총 요약서·겉표지 원본',
      detail: '양식 3·4 · 원본 서식 다운로드',
      url: kftaFile('270003394912', '270003394911'),
      recorded: '2026-12-06',
    },
  ],
  review: {
    title: '전국현장교육연구대회 본심사 · 100점',
    citation: '한국교총 제70회 추진요강 6·7, 양식 3·4',
    criteria: [
      criterion(
        'practice',
        '연구의 현장적용성',
        50,
        '현장 문제와 해결 절차를 연결합니다.',
        '실천 과정과 다른 학급의 적용 조건을 설명합니다.',
      ),
      criterion('content', '연구내용', 25, '문제와 근거의 관계를 설명합니다.', '현장 문제 분석과 결과의 논리를 대조합니다.'),
      criterion('method', '연구방법', 15, '연구 질문에 맞는 자료와 방법을 정합니다.', '도구·수집·분석의 적절성을 확인합니다.'),
      criterion('theme', '연구주제의 접근성', 10, '해당 회차 대주제와 연구를 연결합니다.', '보고서에서 대주제와의 관계를 설명합니다.'),
    ],
  },
  documents: {
    planLabel: '현장교육 연구계획서',
    reportLabel: '현장교육연구보고서',
    summaryLabel: '연구보고서 요약서',
    plan: [
      '현장 문제와 연구 필요성',
      '대주제와 연구 문제',
      '연구 대상과 방법',
      '문제 해결과 중간 점검',
      '자료 수집·분석 계획',
      '예상 효과와 활용',
    ],
    report: [
      '현장 문제·연구 필요성 및 목적',
      '연구 대상·기간 및 방법',
      '문제 해결과 수업 실천',
      '검증 방법 및 연구 결과',
      '결론과 현장 적용',
      '참고문헌 및 부록',
    ],
    designGuide: '제70회 대주제인 행복한 학생과 존중받는 교사, 미래 학교의 방향에 연구 문제를 연결하고 중간 점검 시점을 정한다.',
    actionGuide: '문제 해결을 위해 바꾼 수업과 중간 점검 뒤의 조치를 실제 기록으로 남긴다.',
    evidenceGuide: '질적·양적 자료 중 타당한 방법을 선택하고, 해석과 실제 현장 적용이 가능한 범위를 구분한다.',
    notes: '계획서는 시·도 제출 준비용이며, 연구보고서 예시의 겉표지·요약서는 원본 양식에서 기명 항목을 완성하세요.',
  },
} as const satisfies ContestProfile;

// The 2027 editions come from KFTA's combined guide for both contests (posted 2025-08-20). Its table of
// contents still says 2026; the body, forms and pledges all say 제71회·제58회. Dates are given by month only.
const kfta2027 = {
  title: '2027년도 현장교육연구운동 추진요강',
  detail: '한국교총 공개자료실 · 제71회 현장교육연구대회(4~17쪽)와 제58회 교육자료전(18~31쪽)',
  url: 'https://www.kfta.or.kr/usr/wap/downloadFile.do?app=10025&seq=270001680415&fileSn=0&fileKey=NzU0OTI3MDAwMTY4MDQxNC01NTkzMC04MjE0QVBGXzIwMjUwODIwMDE1ODA1OTE1NDEzMA',
  recorded: '2026-12-14',
} as const;
const kftaArchive = {
  title: '한국교총 공개자료실',
  detail: '‘2027년도 현장교육연구운동 추진요강’ 게시물(2025-08-20)',
  url: 'https://www.kfta.or.kr/usr/wap/list.do?app=10025&listAll=Y',
  recorded: '2026-12-14',
} as const;
const verified2027 = '2027 전국 추진요강 확인';

const field71 = {
  ...field70,
  id: 'field-national-71-2027',
  revision: '2026-12-14',
  revisionNote: '앱에 처음 기록한 기준',
  edition: '2027년도 제71회 · 전국 본선',
  status: verified2027,
  aiUse: {
    rule: '추진요강에 생성형 AI 활용에 관한 조항이 없습니다. 보고서의 표절·모작 조건은 요강을 따릅니다.',
    basis: '2027년도 추진요강 제71회 전문 확인 · 2026-12-14',
  },
  requirements: [
    {
      label: '연구보고서·요약서',
      detail:
        '양식 3 요약서 A4 한 면, 도표 사용 금지. 양식 4 겉표지. 50쪽 이내(겉·속표지, 요약서, 목차 제외 / 참고문헌·부록 포함). 초과 시 3점 감점.',
    },
    {
      label: '한글 편집 규격',
      detail: '휴먼명조 11pt, 줄 간격 140%, 들여쓰기 10. 상·하·우 여백 20, 좌 25. A4 양면 컬러, 좌철·제본(스프링철·겉표지 코팅 금지).',
    },
    {
      label: '출품 경로와 일정',
      detail:
        '시·도 대회 1·2등급 입상작은 반드시 전국 출품. 전국 접수 2027. 3월 초(시·도교총 추천), 예비심사 3월 중, 본심사·발표심사 4월 중. 출품신청서·서약서·요약서·보고서 각 1부와 HWP 또는 PDF 파일. 정확한 날짜는 한국교총 공지 확인.',
    },
    { label: '발표심사 별도 10점', detail: '연구내용의 현장성 3·진실성 4·일반화 가능성 3.' },
  ],
  sources: [kfta2027, kftaArchive],
  review: { ...field70.review, citation: '한국교총 2027년도 추진요강 제71회 6·7, 양식 3·4' },
  documents: {
    ...field70.documents,
    designGuide: '제71회 대주제인 ‘교사가 행복한 학교, 함께 성장하는 교육공동체’에 연구 문제를 연결하고, 중간 점검 시점을 정한다.',
    notes:
      '계획서는 시·도 제출 준비용(5~10쪽 정도 자유 양식)이며, 연구보고서의 겉표지·요약서는 2027년도 추진요강의 양식 3·4에서 기명 항목을 완성하세요.',
  },
} as const satisfies ContestProfile;

const materials58 = {
  ...materials57,
  id: 'materials-national-58-2027',
  revision: '2026-12-14',
  revisionNote: '앱에 처음 기록한 기준',
  edition: '2027년도 제58회 · 전국 본선',
  status: verified2027,
  aiUse: {
    rule: '추진요강에 생성형 AI 활용에 관한 조항이 없습니다. 설명서의 표절·모작 판단 기준은 요강을 따릅니다.',
    basis: '2027년도 추진요강 제58회 전문 확인 · 2026-12-14',
  },
  requirements: [
    {
      label: '설명서·요약서',
      detail:
        '양식 7 겉표지, 양식 8 요약서 A4 1장(단면). 설명서 30쪽 이내(겉·속표지, 요약서, 목차 제외 / 참고문헌·부록 포함). 초과 시 3점 감점.',
    },
    {
      label: '한글 편집 규격',
      detail: '휴먼명조 11pt, 줄 간격 140%, 들여쓰기 10. 상·하·우 여백 20, 좌 25. A4 양면 컬러, 좌철·제본(스프링철·겉표지 코팅 금지).',
    },
    {
      label: '출품 경로와 일정',
      detail:
        '시·도 교육자료전 1등급 입상작만 출품. 전국 설명서 접수 2027. 7월 중, 교육자료 심사 10월 중(실물심사·면접심사). 설명서 8부, 요약서·게시용지 각 1, 출품자료 1점, HWP 또는 PDF. 겉표지에만 인적사항 기재.',
    },
    {
      label: '저작권과 초상권',
      detail:
        '타인이 만든 자료는 원제작자 승인과 사용권 서류 첨부. 에듀넷·EBS 자료는 출처 기재. 사진·영상 속 인물의 초상권 동의는 출품자가 미리 확인.',
    },
  ],
  sources: [kfta2027, kftaArchive],
  review: { ...materials57.review, citation: '한국교총 2027년도 추진요강 제58회 6·7, 양식 7·8' },
  documents: {
    ...materials57.documents,
    notes:
      '제작계획서는 시·도 교육자료전 준비용입니다(시·도 접수 2026. 12월~2027. 4월). 설명서 겉표지·요약서의 기명 항목과 작품 사진은 2027년도 추진요강의 양식 7·8에서 완성하세요.',
  },
} as const satisfies ContestProfile;

const nationalProfiles = [
  {
    id: 'digital-national-20-2026',
    revision: '2026-12-07',
    revisionNote: '앱에 처음 기록한 기준',
    title: '디지털교육연구대회',
    shortTitle: '디지털교육연구대회',
    track: '디지털 교수·학습분과 · 초등',
    edition: '2026년 제20회 · 전국 본선',
    status: verified,
    submissionStatus: finalDraft,
    pending: [],
    layout: 'digital',
    summaryLimit: { pages: 5, figures: true, basis: '요약 5쪽 이내' },
    aiUse: {
      rule: '보고서에 Chat GPT, Gemini 등 생성형 AI 활용 수업 사례가 들어가면 해당 서비스 약관상 의무(연령 제한 등)를 지켜야 하며, 위반 시 등외 처리 등 입상 제한 조치가 있습니다. AI 교육자료·에듀테크를 활용했으나 연구 주제의 교수·학습 개선과 관련성이 적으면 등외 처리 사항입니다. 보고서 작성에 AI를 쓰는 것에 관한 조항은 요강에 없습니다.',
      basis: '제20회 요강 Ⅰ-4 주의사항 표, Ⅱ-4-가 등외 처리 사항 · 2026-12-13 원문 확인',
    },
    pageLimit: { kind: 'report', pages: 20, appendix: false, basis: '본문 20쪽 이내(표지·목차·참고문헌 제외)' },
    requirements: [
      { label: '서식 3-1과 분량', detail: '본문 20쪽·요약 5쪽·참고자료 10쪽 이내. 본문 산정에서 표지·목차·참고문헌 제외. 다단 금지.' },
      { label: '한글 편집 규격', detail: '바탕, 제목 20pt·대제목 15pt. 상·하·머리말·꼬리말 10mm, 좌·우 20mm.' },
      {
        label: '전국 출품',
        detail: '흑백 인쇄 6부 중 5부 블라인드. 기명·블라인드 HWP와 PDF 4종. 출품원서·서약서·개인정보 동의 확인서는 원서식 사용.',
      },
      {
        label: '서류·발표',
        detail: '발표심사 대상작 최종 등급·순위 결정은 서류 60%, 발표 40%. 분량·블라인드·인쇄색·지정 글꼴 위반은 각 1점 감점.',
      },
    ],
    sources: [
      {
        title: '제20회 전국대회 요강 및 서식 3-1 원본',
        detail: '2026. 3. · III-1 라, 바 및 서식 3-1',
        url: file('44d9a1e87281ac99d87f381db6a4ae80'),
        recorded: '2026-12-06',
      },
      { title: '경상북도교육청 공식 배포 페이지', detail: '전국대회 요강 첨부 게시처', url: gbe, recorded: '2026-12-06' },
      {
        title: '에듀넷 S.L.O.W. 입상 사례',
        detail: '설계 PDF 14쪽, 활동·평가 18쪽, 검증 28쪽 · 이전 회차 작성 참고',
        url: 'https://www.edunet.net/rsrchCnfrncRprt/view/120/88774',
        recorded: '2026-12-06',
        type: 'reference',
      },
    ],
    review: {
      title: '디지털 교수·학습분과 심사기준 · 100점',
      citation: '제20회 전국 요강 III-1 라·바, 서식 3-1',
      criteria: [
        criterion('originality', '연구 목적의 독창성', 20, '학급 여건과 선행 사례를 비교합니다.', '연구 배경에서 차별점을 제시합니다.'),
        {
          ...criterion(
            'method',
            '연구방법의 타당성',
            10,
            '교과 목표와 디지털 전략을 연결합니다.',
            '연구 방법에서 과제·평가의 타당성을 설명합니다.',
          ),
          reportSection: 'method',
        },
        criterion(
          'practice',
          '연구 활동의 체계성',
          15,
          '학생 활동과 교사 개입을 계획합니다.',
          '연구 내용에서 실제 활동·산출물을 연결합니다.',
        ),
        criterion('method', '연구 결과의 효과성', 15, '적합한 검증 지표와 자료를 정합니다.', '연구 결과에서 변화와 근거를 대조합니다.'),
        criterion('transfer', '일반화 가능성', 20, '다른 학급의 적용 조건을 고려합니다.', '결론에서 재현 조건과 제한점을 제시합니다.'),
        {
          ...criterion(
            'sources',
            '학교 현장 시사성',
            20,
            '수업 개선에 줄 시사점을 구상합니다.',
            '결과에서 제언을 도출하고 출처를 확인합니다.',
          ),
          reportSection: 'conclusion',
        },
      ],
    },
    documents: {
      planLabel: '연구계획서',
      reportLabel: '연구보고서',
      summaryLabel: '연구보고서 요약서',
      plan: ['학습자와 디지털 여건', '연구 주제와 질문', '디지털 수업 설계', '적용·활동 계획', '성과 검증 계획', '예상 효과와 일반화'],
      report: ['연구 배경 및 목적', '연구 방법', '연구 내용', '연구 결과', '결론 및 일반화', '참고문헌·참고자료'],
      designGuide: '성취기준, 학습 목표, 디지털 도구가 맡은 역할, 교사의 개입, 학생 활동과 평가를 한 흐름으로 연결한다.',
      actionGuide: '도구가 필요한 학습 장면과 학생의 참여·상호작용을 기록하고, 익명화한 실제 산출물의 위치를 표시한다.',
      evidenceGuide: '교수·학습 목표별 관찰 자료와 학생 산출물을 대조하고 기술 접근성 차이와 대안 수업을 확인한다.',
      notes: '연구계획서는 준비용입니다. 연구보고서는 서식 3-1의 구조를 따르는 블라인드 편집본입니다.',
    },
  },
  materials57,
  materials58,
  {
    id: 'character-national-2026',
    revision: '2026-12-07',
    revisionNote: '앱에 처음 기록한 기준',
    title: '인성교육실천사례연구발표대회',
    shortTitle: '인성교육실천사례대회',
    track: '교원 부문 · 초등',
    edition: '2026학년도 · 전국 본선 준비',
    status: '2026 본선 운영 안내 일부 확인',
    submissionStatus: '검토용 · 2026 전국 본선 공문·심사표·서식 확인 필요',
    pending: [
      { label: '교육부·주관기관 본선 시행 공문', detail: '최종 접수 일정·제출 경로·제출물 원문 확인 대기' },
      { label: '전국 교원 부문 심사표', detail: '세부 평가 항목과 배점 원문 확인 대기' },
      { label: '전국 교원 부문 제출 서식', detail: '표지·요약서·분량·파일명·별지 원본 확인 대기' },
    ],
    requirementsTitle: '공개 자료에서 확인한 2026 본선 조건',
    requirements: [
      {
        label: '교원 개인 출품',
        detail: '경북 운영계획의 전국대회 안내는 도대회 교원 1등급을 출품 대상으로 두며, 교원 2인 이상 공동연구를 인정하지 않습니다.',
      },
      { label: '보고서 중심 심사', detail: '보고서에서 대회 취지와의 관련성, 선행연구 표절·모작 여부 등을 확인합니다.' },
      {
        label: '블라인드 범위',
        detail:
          '표지·요약서·본문·부록에서 작성자 성명, 학교명, 시·도와 시·군·구 등 지역명을 확인합니다. 경북 운영계획은 미처리 시 심사 제외로 안내합니다.',
      },
    ],
    exportChecks: [
      '경북 2026 도대회 운영계획 Ⅳ의 전국대회 안내를 참고했습니다.',
      '교원 개인 출품 · 보고서 중심 심사 · 표절·모작 여부 확인',
      '표지·요약서·본문·부록의 작성자 이름, 학교명, 지역명 블라인드 확인',
    ],
    sources: [
      {
        title: '경상북도교육청 2026 도대회 운영계획',
        detail: 'Ⅳ 세부 추진 계획 중 전국대회 안내 · Ⅶ 별지는 경북 도대회 서식',
        url: file('9da918bc9dc0d7d2c1cbf2285e891aa1'),
        recorded: '2026-12-06',
      },
      {
        title: '한국청소년정책연구원 공지사항',
        detail: '2026 본선 공문·심사표·서식 공개 여부 확인 경로',
        url: 'https://www.nypi.re.kr/board?menuKey=D7eWzSzI7U&bbsId=BOARD00015',
        recorded: '2026-12-06',
      },
      {
        title: '한국청소년정책연구원 2025년 운영계획 자료',
        detail: '전년도 본선 참고 · PDF 139쪽',
        url: 'https://www.nypi.re.kr/repository/bitstream/2022.oak/6418/2/25-%EC%84%B8%EB%AF%B8%EB%82%9801.pdf#page=139',
        recorded: '2026-12-06',
      },
    ],
    review: commonReview,
    documents: {
      planLabel: '인성교육 연구계획서',
      reportLabel: '인성교육 연구보고서',
      summaryLabel: '연구보고서 요약서 초안',
      summaryHeadings: ['인성교육 실태와 목표', '대상과 실천 기간', '실천 활동', '행동 변화와 근거', '성찰과 적용 조건'],
      plan: [
        '인성교육 실태와 필요성',
        '핵심 가치·덕목과 행동 목표',
        '교육과정 연계와 연구 설계',
        '실천 활동과 일정',
        '관찰 기준과 검증 계획',
        '예상 변화와 일반화',
      ],
      report: [
        '실태와 인성교육 목표',
        '가치·덕목 중심 연구 설계',
        '인성교육 실천 과정',
        '행동 변화와 근거',
        '성찰과 적용 조건',
        '참고 자료와 익명화 근거',
      ],
      designGuide: '선택한 가치·덕목을 관찰 가능한 행동으로 정의하고 교과·생활교육의 실천 장면과 연결한다.',
      actionGuide: '학생의 선택과 행동, 교사의 피드백, 실천의 지속 여부를 익명 관찰과 학생 성찰로 기록한다.',
      evidenceGuide: '관찰·학생 성찰·산출물을 대조하고, 동의와 익명화가 필요한 자료는 따로 확인한다.',
      notes: '계획서·요약서는 작성용 초안입니다. 제출 전 2026 본선의 공식 원문과 형식을 대조하세요.',
    },
  },
  field70,
  field71,
] as const satisfies readonly ContestProfile[];

export type ProfileId = typeof profile.id | (typeof nationalProfiles)[number]['id'];
export const profiles = [{ ...profile, review: commonReview }, ...nationalProfiles] as const;
export const isProfileId = (id: unknown): id is ProfileId => profiles.some(item => item.id === id);
export const getProfile = (id: ProfileId): ContestProfile => profiles.find(item => item.id === id)!;
export const documentLabels = (profile: ContestProfile) => ({
  plan: profile.documents?.planLabel ?? '연구계획서',
  report: profile.documents?.reportLabel ?? '연구보고서',
});

/** What the app can say about generative AI use for a contest: the checked rule, or a request to check the notice. */
export function aiUseStatus(item: Pick<ContestProfile, 'aiUse'>) {
  return item.aiUse
    ? { confirmed: true, text: item.aiUse.rule, basis: item.aiUse.basis }
    : {
        confirmed: false,
        text: '이 회차 공고에서 생성형 AI 활용 조건을 아직 확인하지 못했습니다. 공고문의 AI 활용·표절·자기 작성 확인 조항을 직접 확인하세요.',
        basis: '',
      };
}

/** The materials contest judges a teaching material, not a lesson study; some inputs and tools differ. */
export const isMaterialsContest = (id: string) => id.startsWith('materials-national-');
