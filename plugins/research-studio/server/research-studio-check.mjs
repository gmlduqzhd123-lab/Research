import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const regions = [
  "서울특별시",
  "서울시",
  "서울",
  "부산광역시",
  "부산",
  "대구광역시",
  "대구",
  "인천광역시",
  "인천",
  "광주광역시",
  "광주",
  "대전광역시",
  "대전",
  "울산광역시",
  "울산",
  "세종특별자치시",
  "경기도",
  "강원특별자치도",
  "강원도",
  "충청북도",
  "충북",
  "충청남도",
  "충남",
  "전북특별자치도",
  "전라북도",
  "전북",
  "전라남도",
  "전남",
  "경상북도",
  "경북",
  "경상남도",
  "경남",
  "제주특별자치도",
  "제주도",
  "제주"
];
const cities = "수원 성남 의정부 안양 부천 광명 평택 동두천 안산 고양 과천 구리 남양주 오산 시흥 군포 의왕 하남 용인 파주 이천 안성 김포 화성 양주 포천 여주 춘천 원주 강릉 동해 태백 속초 삼척 청주 충주 제천 천안 공주 보령 아산 서산 논산 계룡 당진 전주 군산 익산 정읍 남원 김제 목포 여수 순천 나주 광양 포항 경주 김천 안동 구미 영주 영천 상주 문경 경산 창원 진주 통영 사천 김해 밀양 거제 양산 서귀포".split(" ");
const counties = "기장 달성 군위 강화 옹진 울주 연천 가평 양평 홍천 횡성 영월 평창 정선 철원 화천 양구 인제 고성 양양 보은 옥천 영동 증평 진천 괴산 음성 단양 금산 부여 서천 청양 홍성 예산 태안 완주 진안 무주 장수 임실 순창 고창 부안 담양 곡성 구례 고흥 보성 화순 장흥 강진 해남 영암 무안 함평 영광 장성 완도 진도 신안 의성 청송 영양 영덕 청도 고령 성주 칠곡 예천 봉화 울진 울릉 의령 함안 창녕 남해 하동 산청 함양 거창 합천".split(" ");
const districts = "종로 용산 성동 광진 동대문 중랑 성북 강북 도봉 노원 은평 서대문 마포 양천 강서 구로 금천 영등포 동작 관악 서초 강남 송파 강동 영도 부산진 동래 해운대 사하 금정 연제 수영 사상 수성 달서 미추홀 연수 남동 부평 계양 광산 유성 대덕".split(" ");
const bareRegions = "수원 성남 의정부 안양 부천 광명 평택 동두천 안산 과천 남양주 시흥 군포 의왕 하남 파주 김포 포천 춘천 강릉 속초 삼척 청주 충주 제천 천안 아산 서산 논산 당진 군산 익산 정읍 남원 김제 목포 여수 순천 나주 광양 포항 김천 안동 문경 경산 창원 통영 김해 밀양 거제 서귀포 담양 곡성 구례 고흥 화순 해남 영암 함평 완도 신안 울릉 해운대 강남 송파 노원 마포 영등포 일산".split(" ");
const localRegion = new RegExp(
  `(?<![가-힣])(?:(?:${cities.join("|")})시|(?:${counties.join("|")})군|(?:${districts.join("|")})구)(?=[^가-힣]|$|[은는이가을를의에도와과])`,
  "g"
);
const bareRegion = new RegExp(`(?<![가-힣])(?:${bareRegions.join("|")})(?=[^가-힣]|$|[은는의에도와과]|지역)`, "g");
const notNames = /* @__PURE__ */ new Set([
  "모든",
  "대부분",
  "일부",
  "많은",
  "여러",
  "해당",
  "가상",
  "우리",
  "다른",
  "전체",
  "학급",
  "대상",
  "참여",
  "일반",
  "개별",
  "다수",
  "소수",
  "상위",
  "하위",
  "중위",
  "남자",
  "여자",
  "저학년",
  "고학년",
  "초등",
  "전학",
  "신입",
  "같은",
  "다문화",
  "기초",
  "학습",
  "부진",
  "특수",
  "몇몇",
  "담임",
  "이들",
  "학년",
  "모둠",
  "각각",
  "희망",
  "성인",
  "선정",
  "지역",
  "도시",
  "농촌",
  "어촌",
  "참가",
  "연구",
  "실험",
  "비교",
  "통제",
  "관찰",
  "응답",
  "결측",
  "나머지",
  "절반",
  "모두",
  "어느",
  "어떤",
  "이런",
  "그런",
  "모든반",
  "초등학교"
]);
const surnames = new Set(
  "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민나진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예경봉사부".split(
    ""
  )
);
const modifierEndings = new Set("와과의된는을를던적운른한".split(""));
function looksLikeName(word) {
  return surnames.has(word[0]) && !modifierEndings.has(word.at(-1)) && !notNames.has(word);
}
const rules = [
  { type: "전화번호", level: "high", pattern: /(?<!\d)(?:01[016789]|02|0[3-6][1-5]|070)[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g },
  { type: "주민등록번호 형식", level: "high", pattern: /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[-\s]?[1-8]\d{6}(?!\d)/g },
  { type: "이메일", level: "high", pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  {
    type: "학교명",
    level: "high",
    pattern: /[가-힣]{1,10}(?:초등학교|중학교|고등학교|유치원|초교)/g,
    accept: (match) => notNames.has(match[0].replace(/(초등학교|중학교|고등학교|유치원|초교)$/, "")) || /^(초등학교|중학교|고등학교)$/.test(match[0]) ? null : match[0]
  },
  {
    type: "지역명",
    level: "caution",
    pattern: new RegExp(`(?<![가-힣])(?:${regions.join("|")})(?=[^가-힣]|$|[은는이가을를의에도와과시])`, "g")
  },
  { type: "지역명", level: "caution", pattern: localRegion },
  { type: "지역명", level: "caution", pattern: bareRegion },
  {
    type: "이름으로 보이는 표현",
    level: "caution",
    pattern: /(?<![가-힣])([가-힣]{2,3})\s?(?:학생|어린이)(?=[이가은는을를의와과도에들]|\s|[,.)]|$)/g,
    accept: (match) => looksLikeName(match[1]) ? match[0] : null
  }
];
function scanText(text2) {
  const found = [];
  for (const rule of rules) {
    rule.pattern.lastIndex = 0;
    for (let match = rule.pattern.exec(text2); match; match = rule.pattern.exec(text2)) {
      const value = rule.accept ? rule.accept(match) : match[0];
      if (value) found.push({ type: rule.type, level: rule.level, match: value.trim() });
    }
  }
  return found;
}
const rieul = Array.from({ length: 399 }, (_, i) => String.fromCharCode(44032 + i * 28 + 8)).join("");
const planPhrases = new RegExp(
  `[가-힣]*(?:예정이다|예정임|예정\\.|할 계획이다|[${rieul}] 것이다|하겠다|하고자 한다|기대된다|예상된다|것으로 예상한다)`,
  "g"
);
const aiRequestKind = "research-studio-ai-request";
const aiSuggestionsKind = "research-studio-ai-suggestions";
const aiFiles = {
  guide: "CLAUDE.md",
  request: "project.json",
  suggestions: "ai-suggestions.json",
  readme: "읽어 주세요.txt",
  checker: "tools/research-studio-check.mjs",
  server: "tools/research-studio-mcp.mjs"
};
const aiSectionChars = 3200;
const aiLimits = { sections: 12, paragraphs: 50, reason: 500, captions: 24, caption: 200, notes: 100, note: 2e3 };
const record = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
const isKind = (value) => value === "plan" || value === "report";
const text = (value, max) => typeof value === "string" && value.length <= max;
function readAiSuggestions(source) {
  let value;
  try {
    value = JSON.parse(source);
  } catch {
    return { matched: false, suggestions: null, errors: ["JSON 형식이 아닙니다. 쉼표·따옴표·괄호를 확인하세요."] };
  }
  if (!record(value) || value.kind !== aiSuggestionsKind)
    return { matched: false, suggestions: null, errors: [`kind가 "${aiSuggestionsKind}"인 AI 제안 파일이 아닙니다.`] };
  const errors = [];
  if (value.version !== 1) errors.push("version은 1이어야 합니다.");
  if (!text(value.requestId, 80) || !value.requestId) errors.push("requestId에 project.json의 id를 그대로 적으세요.");
  if (!text(value.profileId, 100) || !value.profileId) errors.push("profileId에 project.json의 profileId를 그대로 적으세요.");
  if (!text(value.createdAt, 40) || !value.createdAt)
    errors.push("createdAt에 제안을 만든 시각을 ISO 8601 형식(예: 2026-12-15T10:00:00Z)으로 적으세요.");
  const list = (key, max) => {
    const items = value[key] ?? [];
    if (!Array.isArray(items)) {
      errors.push(`${key}는 배열이어야 합니다.`);
      return [];
    }
    if (items.length > max) errors.push(`${key}는 ${max}개까지 넣을 수 있습니다.`);
    return items.slice(0, max);
  };
  const sections = [];
  list("sections", aiLimits.sections).forEach((item, i) => {
    const at = `sections[${i}]`;
    if (!record(item) || !isKind(item.kind) || !text(item.id, 40)) {
      errors.push(`${at}: kind('plan' 또는 'report')와 id를 project.json의 절에서 그대로 적으세요.`);
      return;
    }
    const paragraphs = item.paragraphs;
    if (!Array.isArray(paragraphs) || !paragraphs.length || paragraphs.length > aiLimits.paragraphs || !paragraphs.every((paragraph) => typeof paragraph === "string" && paragraph.trim() && paragraph.length <= 4e3)) {
      errors.push(`${at}: paragraphs는 빈 문자열이 없는 문단 배열(1~${aiLimits.paragraphs}개)이어야 합니다.`);
      return;
    }
    if (paragraphs.some((paragraph) => /\n\s*\n/.test(paragraph))) {
      errors.push(`${at}: 한 문단 안에 빈 줄을 넣지 말고 문단을 나눠 배열에 넣으세요.`);
      return;
    }
    if (paragraphs.join("\n\n").length > aiSectionChars) {
      errors.push(`${at}: 한 절은 ${aiSectionChars.toLocaleString("ko-KR")}자(문단 사이 빈 줄 포함) 이내여야 앱에서 편집할 수 있습니다.`);
      return;
    }
    if (item.base !== void 0 && !text(item.base, 40)) {
      errors.push(`${at}: base는 project.json의 값을 그대로 적으세요.`);
      return;
    }
    if (item.reason !== void 0 && !text(item.reason, aiLimits.reason)) {
      errors.push(`${at}: reason은 ${aiLimits.reason}자 이내로 적으세요.`);
      return;
    }
    sections.push({
      kind: item.kind,
      id: item.id,
      paragraphs: paragraphs.map((paragraph) => paragraph.trim()),
      ...item.base ? { base: item.base } : {},
      ...item.reason ? { reason: item.reason.trim() } : {}
    });
  });
  const captions = [];
  list("captions", aiLimits.captions).forEach((item, i) => {
    if (!record(item) || !text(item.photoId, 100) || typeof item.caption !== "string" || !item.caption.trim() || item.caption.trim().length > aiLimits.caption || item.reason !== void 0 && !text(item.reason, aiLimits.reason)) {
      errors.push(`captions[${i}]: photoId와 ${aiLimits.caption}자 이내의 caption을 적으세요.`);
      return;
    }
    captions.push({
      photoId: item.photoId,
      caption: item.caption.trim(),
      ...item.reason ? { reason: item.reason.trim() } : {}
    });
  });
  const notes = [];
  list("notes", aiLimits.notes).forEach((item, i) => {
    if (!record(item) || !isKind(item.kind) || !text(item.sectionId, 40) || typeof item.text !== "string" || !item.text.trim() || item.text.length > aiLimits.note) {
      errors.push(`notes[${i}]: kind, sectionId와 ${aiLimits.note}자 이내의 text를 적으세요.`);
      return;
    }
    notes.push({ kind: item.kind, sectionId: item.sectionId, text: item.text.trim() });
  });
  if (!errors.length && !sections.length && !captions.length && !notes.length)
    errors.push("sections, captions, notes 가운데 하나 이상을 채우세요.");
  return {
    matched: true,
    errors,
    suggestions: errors.length ? null : {
      kind: aiSuggestionsKind,
      version: 1,
      requestId: value.requestId,
      profileId: value.profileId,
      createdAt: value.createdAt,
      sections,
      captions,
      notes
    }
  };
}
function numbersIn(source) {
  const found = /* @__PURE__ */ new Set();
  for (const match of source.match(/\d[\d,]*(?:\.\d+)?/g) ?? []) {
    const value = Number(match.replace(/,/g, ""));
    if (Number.isFinite(value)) found.add(String(value));
  }
  return found;
}
function unknownNumbers(suggested, facts) {
  const known = typeof facts === "string" ? numbersIn(facts) : facts;
  return [...numbersIn(suggested)].filter((value) => !known.has(value) && !(Number.isInteger(Number(value)) && Number(value) <= 10));
}
function sourceFromRequest(request) {
  return {
    requestId: request.id,
    profileId: request.profileId,
    labels: request.contest.labels,
    documents: request.documents,
    photos: request.evidence.photos.map((photo) => ({ id: photo.id, caption: photo.caption })),
    facts: JSON.stringify([request.inputs, request.evidence, request.documents, request.contest.pageLimit ?? null])
  };
}
function readAiRequest(source) {
  const value = JSON.parse(source);
  if (!record(value) || value.kind !== aiRequestKind || value.version !== 1 || typeof value.id !== "string" || !record(value.documents) || !record(value.evidence) || !record(value.contest)) {
    throw new Error("project.json이 연구대회 작업실의 AI 작업 파일이 아닙니다. 앱에서 AI 작업 폴더를 다시 만들어 주세요.");
  }
  return value;
}
function checkAiSuggestions(source, suggestions, strict = false) {
  const issues = [];
  const known = numbersIn(source.facts);
  const checks = [];
  if (suggestions.profileId !== source.profileId)
    issues.push({ level: "error", where: "profileId", message: "다른 대회 프로젝트의 제안입니다." });
  if (source.requestId && suggestions.requestId !== source.requestId) {
    issues.push({
      level: strict ? "error" : "warn",
      where: "requestId",
      message: strict ? "requestId는 project.json의 id를 그대로 적으세요." : "가장 최근에 만든 AI 작업 폴더가 아닌 이전 폴더에 대한 제안입니다. 그 뒤에 고친 내용과 겹치지 않는지 확인하세요."
    });
  }
  const seen = /* @__PURE__ */ new Set();
  suggestions.sections.forEach((suggestion, i) => {
    const current = source.documents[suggestion.kind]?.find((item) => item.id === suggestion.id);
    if (!current) {
      issues.push({
        level: "error",
        where: `sections[${i}]`,
        message: `${suggestion.kind} 문서에 ‘${suggestion.id}’ 절이 없습니다. project.json의 documents에 있는 id를 쓰세요.`
      });
      return;
    }
    const where = `${source.labels[suggestion.kind]} · ${current.title}`;
    const key = `${suggestion.kind}:${suggestion.id}`;
    if (seen.has(key)) {
      issues.push({ level: "error", where, message: "같은 절을 두 번 제안했습니다. 하나로 합치세요." });
      return;
    }
    seen.add(key);
    const joined = suggestion.paragraphs.join("\n");
    const unchanged = JSON.stringify(suggestion.paragraphs) === JSON.stringify(current.paragraphs);
    const changedSince = Boolean(suggestion.base) && suggestion.base !== current.base;
    if (strict && !suggestion.base)
      issues.push({ level: "error", where, message: "base에 project.json의 이 절 base 값을 그대로 적으세요." });
    if (changedSince)
      issues.push({
        level: strict ? "error" : "warn",
        where,
        message: strict ? "base가 project.json의 값과 다릅니다. 그대로 복사하세요." : "AI 작업 폴더를 만든 뒤 이 절이 바뀌었습니다. 지금 문장을 덮어씁니다."
      });
    if (unchanged) issues.push({ level: "warn", where, message: "지금 문장과 같습니다. 바꿀 것이 없으면 이 절은 빼세요." });
    const numbers = unknownNumbers(joined, known);
    if (numbers.length)
      issues.push({
        level: "warn",
        where,
        message: `자료에 없는 숫자: ${numbers.join(", ")}. 지우거나, 자료로 계산한 값이면 reason에 계산식을 적으세요.`
      });
    const wording = suggestion.kind === "report" ? [...new Set(joined.match(planPhrases) ?? [])] : [];
    if (wording.length)
      issues.push({
        level: "warn",
        where,
        message: `보고서에 계획 표현이 있습니다: ${wording.join(", ")}. 실행한 사실은 과거형으로 쓰세요.`
      });
    const identity = scanText(joined).map((item) => ({ level: item.level, match: item.match }));
    identity.filter((item) => !current.paragraphs.join("\n").includes(item.match)).forEach(
      (item) => issues.push({
        level: item.level === "high" ? "error" : "warn",
        where,
        message: `${item.level === "high" ? "식별 정보" : "식별 정보일 수 있는 표현"}: ‘${item.match}’. 학생·학교·지역을 알 수 있는 말은 쓰지 마세요.`
      })
    );
    checks.push({ suggestion, current, where, unchanged, changedSince, unknownNumbers: numbers, planWording: wording, identity });
  });
  const captions = /* @__PURE__ */ new Set();
  suggestions.captions.forEach((caption, i) => {
    const photo = source.photos.find((item) => item.id === caption.photoId);
    if (!photo) {
      issues.push({ level: "error", where: `captions[${i}]`, message: "보낸 사진 목록에 없는 photoId입니다." });
      return;
    }
    if (captions.has(caption.photoId))
      issues.push({ level: "error", where: `captions[${i}]`, message: "같은 사진의 설명을 두 번 제안했습니다." });
    captions.add(caption.photoId);
    scanText(caption.caption).forEach(
      (item) => issues.push({
        level: item.level === "high" ? "error" : "warn",
        where: `사진 설명 ${i + 1}`,
        message: `식별 정보일 수 있는 표현: ‘${item.match}’`
      })
    );
  });
  suggestions.notes.forEach((note, i) => {
    if (!source.documents[note.kind]?.some((item) => item.id === note.sectionId))
      issues.push({ level: "error", where: `notes[${i}]`, message: `${note.kind} 문서에 ‘${note.sectionId}’ 절이 없습니다.` });
  });
  return { issues, sections: checks };
}
function checkTexts(requestText, suggestionsText) {
  const request = readAiRequest(requestText);
  const read = readAiSuggestions(suggestionsText);
  if (!read.suggestions) return finish(read.errors.length ? read.errors : ["제안 파일을 읽지 못했습니다."], [], "");
  const { issues } = checkAiSuggestions(sourceFromRequest(request), read.suggestions, true);
  const line = (item) => `${item.where}: ${item.message}`;
  const { sections, captions, notes } = read.suggestions;
  return finish(
    issues.filter((item) => item.level === "error").map(line),
    issues.filter((item) => item.level === "warn").map(line),
    `문장 제안 ${sections.length}절, 사진 설명 ${captions.length}건, 검토 의견 ${notes.length}건을 확인했습니다.`
  );
}
function finish(errors, warnings, counted) {
  const report = [
    `AI 제안 검사: 오류 ${errors.length}건, 경고 ${warnings.length}건`,
    ...errors.map((item) => `[오류] ${item}`),
    ...warnings.map((item) => `[경고] ${item}`),
    counted,
    errors.length ? "오류를 고친 뒤 다시 검사하세요. 오류가 있으면 앱이 그 항목을 반영하지 않습니다." : warnings.length ? "경고를 읽고 필요하면 고치세요. 고치지 않은 경고는 앱이 선생님께 보여 줍니다." : "선생님께 앱에서 ‘AI 제안 불러오기’를 누르라고 안내하세요."
  ].filter(Boolean).join("\n");
  return { ok: errors.length === 0, errors, warnings, report };
}
function isWorkFolder(folder) {
  try {
    const value = JSON.parse(readFileSync(join(folder, aiFiles.request), "utf8"));
    return value?.kind === aiRequestKind;
  } catch {
    return false;
  }
}
async function checkFolder(folder) {
  const requestText = await readFile(join(folder, aiFiles.request), "utf8");
  const path = join(folder, aiFiles.suggestions);
  if (!existsSync(path)) return finish([`${aiFiles.suggestions}이 아직 없습니다. CLAUDE.md의 형식대로 저장한 뒤 검사하세요.`], [], "");
  return checkTexts(requestText, await readFile(path, "utf8"));
}
function workFolder(argument) {
  if (argument) return resolve(argument);
  const above = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  return isWorkFolder(above) ? above : process.cwd();
}
const invoked = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const folder = workFolder(process.argv[2]);
  checkFolder(folder).then(
    (result) => {
      console.log(result.report);
      process.exitCode = result.ok ? 0 : 1;
    },
    (error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 2;
    }
  );
}
export {
  aiFiles,
  checkFolder,
  checkTexts,
  isWorkFolder,
  readAiRequest,
  readAiSuggestions,
  workFolder
};
