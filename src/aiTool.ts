import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  aiFiles,
  aiRequestKind,
  checkAiSuggestions,
  readAiRequest,
  readAiSuggestions,
  sourceFromRequest,
  type AiRequest,
  type AiSuggestions,
} from './aiCheck';

/**
 * The check tool in every AI work folder: `node tools/research-studio-check.mjs`. It judges
 * `ai-suggestions.json` the way the app will, so Claude can fix it before the teacher opens it.
 * The MCP server imports the same functions.
 */
export { aiFiles, readAiRequest, readAiSuggestions };
export type { AiRequest, AiSuggestions };

export type FolderCheck = { ok: boolean; errors: string[]; warnings: string[]; report: string };

export function checkTexts(requestText: string, suggestionsText: string): FolderCheck {
  const request = readAiRequest(requestText);
  const read = readAiSuggestions(suggestionsText);
  if (!read.suggestions) return finish(read.errors.length ? read.errors : ['제안 파일을 읽지 못했습니다.'], [], '');
  const { issues } = checkAiSuggestions(sourceFromRequest(request), read.suggestions, true);
  const line = (item: { where: string; message: string }) => `${item.where}: ${item.message}`;
  const { sections, captions, notes } = read.suggestions;
  return finish(
    issues.filter(item => item.level === 'error').map(line),
    issues.filter(item => item.level === 'warn').map(line),
    `문장 제안 ${sections.length}절, 사진 설명 ${captions.length}건, 검토 의견 ${notes.length}건을 확인했습니다.`,
  );
}

function finish(errors: string[], warnings: string[], counted: string): FolderCheck {
  const report = [
    `AI 제안 검사: 오류 ${errors.length}건, 경고 ${warnings.length}건`,
    ...errors.map(item => `[오류] ${item}`),
    ...warnings.map(item => `[경고] ${item}`),
    counted,
    errors.length
      ? '오류를 고친 뒤 다시 검사하세요. 오류가 있으면 앱이 그 항목을 반영하지 않습니다.'
      : warnings.length
        ? '경고를 읽고 필요하면 고치세요. 고치지 않은 경고는 앱이 선생님께 보여 줍니다.'
        : '선생님께 앱에서 ‘AI 제안 불러오기’를 누르라고 안내하세요.',
  ]
    .filter(Boolean)
    .join('\n');
  return { ok: errors.length === 0, errors, warnings, report };
}

/** True for a folder the app wrote: its project.json is an AI work request. */
export function isWorkFolder(folder: string) {
  try {
    const value = JSON.parse(readFileSync(join(folder, aiFiles.request), 'utf8'));
    return value?.kind === aiRequestKind;
  } catch {
    return false;
  }
}

export async function checkFolder(folder: string): Promise<FolderCheck> {
  const requestText = await readFile(join(folder, aiFiles.request), 'utf8');
  const path = join(folder, aiFiles.suggestions);
  if (!existsSync(path)) return finish([`${aiFiles.suggestions}이 아직 없습니다. CLAUDE.md의 형식대로 저장한 뒤 검사하세요.`], [], '');
  return checkTexts(requestText, await readFile(path, 'utf8'));
}

/** The folder to check: an argument, the folder above this tool, or where the command runs. */
export function workFolder(argument?: string) {
  if (argument) return resolve(argument);
  const above = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  return isWorkFolder(above) ? above : process.cwd();
}

const invoked = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  const folder = workFolder(process.argv[2]);
  checkFolder(folder).then(
    result => {
      console.log(result.report);
      process.exitCode = result.ok ? 0 : 1;
    },
    error => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 2;
    },
  );
}
