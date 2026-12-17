# Claude와 함께 쓰기

연구대회 작업실은 서버 없이 **AI 작업 폴더**를 주고받는 방식으로 Claude와 연결한다. 앱은 모델을 직접 부르지 않고, API 키도 다루지 않는다. 선생님이 쓰는 Claude(Claude Code 또는 Claude 데스크톱 앱)가 폴더를 읽고 `ai-suggestions.json`을 써 두면, 앱이 그 파일을 읽어 선생님이 고른 항목만 반영한다. 설치가 어려우면 요청을 복사해 Claude 채팅에 붙여넣고, 받은 답을 앱에 붙여넣는 방법도 있다(2절). 앱은 이 브라우저에서 쓸 수 있는 방법을 먼저 보이고, 다른 하나는 ‘다른 방법’을 눌러 펼친다(폴더에 쓸 수 있는 크롬·엣지는 폴더 방식이 먼저, 휴대폰·사파리·파이어폭스는 채팅 방식이 먼저).

## 1. 선생님이 쓰는 순서

1. 계획서·보고서 초안을 만들고 실행 기록과 사진 확인을 마친다.
2. **점검·출력** 단계의 **Claude와 함께 다듬기**에서 **AI 작업 폴더 만들기**를 누른다.
   - 컴퓨터의 크롬·엣지: 폴더를 고르면 그 안에 ‘대회 이름 AI 작업’ 폴더를 만들어 쓴다. 다음부터는 같은 폴더에 다시 쓴다.
   - 그 밖의 브라우저: ZIP을 내려받아 압축을 푼다.
3. Claude에게 맡긴다.
   - **Claude Code(터미널)**: 그 폴더에서 `claude`를 실행하고 “보고서 말투를 고쳐 줘”, “사진 설명을 써 줘”, “심사 기준으로 점검해 줘”처럼 말한다.
   - **Claude 데스크톱 앱의 Code 탭**: 그 폴더를 고르고 같은 방식으로 말한다.
   - 폴더의 `CLAUDE.md`에 규칙·심사 기준·절 목록·파일 형식이 있어 Claude가 그대로 따른다.
4. 앱에서 **AI 제안 불러오기**(ZIP을 쓴 경우 **AI 제안 파일 고르기**)를 누른다. 프로젝트 메뉴의 백업 불러오기에 `ai-suggestions.json`을 넣어도 된다.
5. **AI 제안 확인** 창에서 반영할 절·사진 설명·검토 의견을 고른다.
   - 자료에 없는 숫자, 학생·학교를 알 수 있는 말, 보고서에 남은 ‘~할 것이다’ 같은 계획 표현을 경고한다.
   - 선생님이 이미 고친 절, 폴더를 만든 뒤 바뀐 절, 확실한 식별 정보가 들어간 절은 기본으로 고르지 않는다.
   - 반영 전 초안은 버전 기록에 남는다.
6. 반영한 절은 목차와 편집기에 **AI**로 표시된다. 직접 읽고 **확인 완료**를 눌러야 그 문서(HWPX·DOCX)를 내려받을 수 있다. **AI 제안 버리기**는 반영하기 전 문장으로 돌린다(그 버전이 버전 기록에서 밀려났으면 자동 문안으로 돌리고 그렇게 알린다).
7. 반영·확인 완료·버리기는 날짜와 절 제목으로만 **AI 활용 기록**에 남는다(본문은 남기지 않는다). 점검·출력의 ‘제출 직전 최종 점검’에서 확인을 마친 절만 담은 AI 활용 문장을 복사해 대회가 정한 곳에 고쳐 쓸 수 있다.
8. 검토 의견은 해당 절의 동료 의견 자리에 ‘Claude(AI)’ 의견으로 붙는다.

- 같은 폴더에 **다시 쓰기**를 하면 Claude가 지난번에 저장한 `ai-suggestions.json`은 `ai-suggestions-이전.json`으로 이름을 바꿔 둔다. 앱과 Claude가 지난 답을 새 답으로 착각하지 않는다.

## 2. 설치 없이: Claude 채팅으로 하기

Claude Code나 Node.js를 설치할 수 없는 학교 컴퓨터에서 쓴다.

1. **Claude 채팅으로 하기**의 **채팅용 요청 복사**를 누른다. 작업 규칙과 `project.json` 내용이 한 글로 복사된다. 브라우저가 복사를 막으면 같은 글을 칸에 펼쳐 주므로 직접 복사한다.
2. Claude 채팅(claude.ai 또는 Claude 앱)의 새 대화에 붙여넣고 “보고서 말투를 고쳐 줘”처럼 말한다.
3. Claude의 답(설명과 ```json 코드 블록)을 그대로 복사해 **Claude의 답 붙여넣기** 칸에 넣고 **답 읽기**를 누른다. 앱이 코드 블록을 찾아 폴더 방식과 같은 검사와 확인 창을 거친다.

사진은 채팅으로 보내지 않으므로 사진 설명은 폴더 방식에서만 쓴다. 채팅에 붙여넣은 내용도 Anthropic 서버에서 처리된다.

## 3. 폴더에 들어가는 것

| 파일 | 내용 |
| --- | --- |
| `CLAUDE.md` | 작업 규칙, 할 수 있는 일, 심사 기준, 절 목록, 제안 파일 형식, 검사 방법 |
| `project.json` | 대회 조건(분량·생성형 AI 활용 조건·출처), 연구 정보, 실행 기록·집계·참고문헌, 계획서·보고서 본문 |
| `photos/photo-N.jpg` | 초상권 동의와 ‘알아볼 수 있는 얼굴·이름표·학교명 없음’ 확인을 마친 사진만 |
| `tools/research-studio-check.mjs` | 앱과 같은 기준의 제안 검사 도구(Node.js) |
| `tools/research-studio-mcp.mjs` | 폴더 전용 MCP 서버(Node.js, 의존성 없음) |
| `.claude/settings.json` | `ai-suggestions.json` 쓰기와 검사 도구 실행만 미리 허락 |
| `읽어 주세요.txt` | 사용 순서 |
| `ai-suggestions-이전.json` | 다시 쓰기 전 요청에 대한 Claude의 답(있을 때). 앱은 읽지 않는다. |

프로젝트 이름, 동료 이름, 검토 기록, 버전 기록은 넣지 않는다. 반영하지 않은 입력이 있거나 확실한 식별 정보가 남아 있으면 폴더를 만들지 않는다. Claude에서 폴더를 열면 그 내용은 Anthropic 서버에서 처리되므로, 만들기 전 확인 창에서 이를 알린다. 대회 요강의 생성형 AI 활용 조건은 앱 화면과 `CLAUDE.md`에 함께 표시하며, 확인되지 않은 대회는 공고문을 직접 확인한다.

## 4. Claude Code 플러그인(선택)

폴더만으로도 동작하지만, 플러그인을 설치하면 보고서 다듬기 스킬과 MCP 도구를 어느 폴더에서나 쓸 수 있다.

```
/plugin marketplace add gmlduqzhd123-lab/Research
/plugin install research-studio@research-studio-tools
```

| 도구 | 하는 일 |
| --- | --- |
| `read_project` | `CLAUDE.md`와 `project.json` 읽기 |
| `view_photo` | `photos/photo-N.jpg` 보기 |
| `check_suggestions` | 제안을 앱과 같은 기준으로 검사 |
| `save_suggestions` | 검사를 통과할 때만 `ai-suggestions.json`에 저장 |

폴더는 `--folder` 인수, `RESEARCH_STUDIO_FOLDER` 환경 변수, 스크립트가 들어 있는 작업 폴더, Claude Code의 프로젝트 폴더, 현재 폴더 순서로 찾는다.

## 5. Claude 데스크톱 앱 채팅에 도구 연결(선택)

Code 탭 대신 일반 채팅에서 쓰려면 Node.js를 설치하고 설정 파일에 폴더의 MCP 서버를 적는다. 경로는 실제 AI 작업 폴더의 절대 경로로 바꾼다.

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "research-studio": {
      "command": "node",
      "args": ["C:\\Users\\선생님\\Documents\\전국현장교육연구대회 AI 작업\\tools\\research-studio-mcp.mjs"]
    }
  }
}
```

앱을 다시 시작한 뒤 “연구대회 작업실 폴더를 읽고 보고서 말투를 고쳐 줘”처럼 말한다.

## 6. 관리자: 대회 요강 갱신

이 저장소의 `.claude/skills/contest-update/SKILL.md`는 대회 공고·추진요강을 원문에서 확인해 `src/competition.ts` 프로필에 반영하는 순서다. 같은 회차·단계의 원문에서 확인한 조건만 넣고, 공식 규정과 작성 참고의 출처를 구분한다. 결과는 출처 비교표가 담긴 초안 풀 리퀘스트로만 올리고 병합은 사람이 한다. 바뀐 것이 없으면 아무것도 만들지 않는다. 매월 한 번 이 스킬을 실행하는 예약 작업을 Claude Code에 두어 쓴다.

## 7. 개발 메모

- 검사 규칙은 `src/aiCheck.ts`에 있고 앱과 도구가 함께 쓴다. 도구는 `npm run build`의 `vite.tools.config.ts`가 `dist/claude/`로 만들고, 앱은 폴더를 만들 때 이 파일을 넣는다.
- MCP 서버 원본은 `plugins/research-studio/server/research-studio-mcp.mjs`다. `src/aiCheck.ts`, `src/aiTool.ts`, `src/identity.ts`, `src/wording.ts`를 바꾸면 `npm run plugin:sync`로 플러그인의 검사 도구를 갱신해 함께 커밋한다(`e2e/claude.spec.ts`가 같은지 확인한다).
- Claude 관련 상태와 동작은 `src/useClaude.tsx`, 화면은 `src/AiPanel.tsx`·`src/AiReview.tsx`에 있다.
- 단일 HTML판에는 도구 파일이 없어 `tools/` 없이 ZIP을 만들고, Claude는 `CLAUDE.md`의 형식만 보고 제안을 쓴다. 앱이 불러올 때 같은 검사를 한다.
