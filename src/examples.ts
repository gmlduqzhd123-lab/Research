/** Made-up example research for each contest, for trying the app without real data. */
import type { ProfileId } from './competition';
import type { Research } from './model';

export const exampleResearch: Research = {
  title: '실험 증거를 연결하는 과학 설명 수업 연구',
  subject: '과학',
  grade: '5',
  count: '24',
  baseline: '가상 학급에서는 관찰 결과를 기록하지만, 어떤 기록이 자신의 설명을 뒷받침하는지 말하는 데 어려움이 있다.',
  goal: '관찰 증거를 선택하고 증거와 주장을 연결하는 과학 설명력을 기른다.',
  unit: '관찰 결과를 활용한 과학적 설명',
  period: '4차시 운영 예정',
};

export const materialsExample: Research = {
  ...exampleResearch,
  subject: '수학',
  title: '분수 크기를 비교하는 조립형 활동판',
  baseline: '가상 학급 학생들은 분수를 기호로 비교할 수 있지만 그림으로 그 이유를 설명하기 어렵다.',
  unit: '분수의 크기 비교',
  goal: '두 분수의 크기를 조립형 활동판으로 나타내고 비교의 근거를 설명한다.',
};

export const fieldExample: Research = {
  ...exampleResearch,
  subject: '국어',
  title: '근거에 응답하는 독서 대화로 읽기 참여 높이기',
  baseline: '가상 학급에서 읽기 토론에 참여하는 학생이 일부에 집중되고 근거를 제시하는 발언이 적다.',
  unit: '읽기 토의',
  goal: '학생마다 글 속 근거를 들어 말하고 친구 설명에 질문으로 응답한다.',
};

export const contestExamples: Partial<Record<ProfileId, Research>> = {
  'digital-national-20-2026': {
    ...exampleResearch,
    title: '디지털 공동기록으로 과학 설명 고치기',
    unit: '실험 결과와 디지털 협업 기록',
    goal: '공동기록에서 증거를 찾아 자신의 설명을 수정하고 수정 이유를 밝힌다.',
  },
  'materials-national-57-2026': materialsExample,
  'materials-national-58-2027': materialsExample,
  'character-national-2026': {
    ...exampleResearch,
    subject: '도덕',
    title: '존중을 실천하는 학급 대화',
    baseline: '가상 학급 모둠 대화에서 친구의 의견을 끝까지 듣지 않고 자신의 의견을 반복하는 모습이 관찰되었다.',
    unit: '존중과 협력',
    goal: '친구의 말을 요약하고 서로의 제안을 존중하는 표현으로 답한다.',
  },
  'field-national-70-2026': fieldExample,
  'field-national-71-2027': fieldExample,
};

/** Observations for the fictional example; every line describes an invented class. */
export const exampleObservations = [
  '가상 학급: 처음 과제에서 근거를 표시한 학생은 일부였고, 많은 학생이 결론만 적었다.',
  '가상 학급: 기록에서 근거를 골라 밑줄을 긋는 학생이 늘었고, 고른 이유를 묻자 짧게 답했다.',
  '가상 학급: 모둠 비교 뒤 절반가량이 자기 설명에 근거를 한 가지 더 보탰다.',
  '가상 학급: 새 자료에서도 근거를 들어 말하는 학생이 많아졌으나, 근거가 둘 이상인 경우는 적었다.',
];

export const materialsObservations = [
  '가상 제작: 설계도 초안에서 활동판 조각 크기를 학생 손에 맞게 줄였다.',
  '가상 제작: 시제품 두 벌을 만들었고, 조각 연결부가 헐거워 자석을 덧붙였다.',
  '가상 학급: 활동판으로 두 분수를 나란히 놓고 비교 이유를 말하는 학생이 늘었다.',
  '가상 학급: 사용 안내를 보고 다른 학급 교사가 같은 순서로 활동을 진행할 수 있었다.',
];
