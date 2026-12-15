#!/usr/bin/env node
/**
 * 연구대회 작업실 MCP 서버. Claude가 AI 작업 폴더를 읽고, 사진을 보고, 제안을 검사해 저장하는 도구를 줍니다.
 * 의존성 없이 Node.js(20 이상)만으로 돌아가며, 표준 입출력으로 JSON-RPC를 주고받습니다.
 * 폴더 밖의 파일은 읽거나 쓰지 않고, 네트워크를 쓰지 않습니다.
 *
 * The research studio MCP server: tools for Claude to read an AI work folder, look at its photos and
 * check and save suggestions. It needs only Node.js, speaks newline-delimited JSON-RPC on stdio, and
 * touches nothing outside the folder.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { aiFiles, checkFolder, checkTexts, isWorkFolder, readAiRequest } from './research-studio-check.mjs';

const serverInfo = { name: 'research-studio', title: '연구대회 작업실', version: '1.0.0' };
const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const instructions = [
  '연구대회 작업실 앱이 만든 AI 작업 폴더(project.json, CLAUDE.md가 있는 폴더)에서 계획서·보고서 제안을 만드는 도구입니다.',
  '먼저 read_project로 CLAUDE.md의 규칙과 project.json을 읽고 그대로 따르세요. 사진은 view_photo로 봅니다.',
  '제안은 save_suggestions로 저장합니다. 저장할 때 앱과 같은 검사를 하며, 오류가 있으면 저장하지 않습니다.',
].join(' ');

class ToolError extends Error {}

const folderProperty = { type: 'string', description: 'AI 작업 폴더의 절대 경로. 생략하면 서버가 시작된 작업 폴더를 씁니다.' };
const tools = [
  {
    name: 'read_project',
    title: 'AI 작업 폴더 읽기',
    description: 'AI 작업 폴더의 CLAUDE.md(작업 규칙)와 project.json(연구 정보, 실행 기록, 계획서·보고서 절, 대회 기준)을 읽습니다. 제안을 만들기 전에 먼저 읽으세요.',
    inputSchema: { type: 'object', properties: { folder: folderProperty }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'view_photo',
    title: '수업 사진 보기',
    description: 'project.json의 evidence.photos에 있는 사진 하나를 봅니다. 선생님이 얼굴을 가리고 확인한 사진입니다. 사진 설명(captions)을 쓸 때 씁니다.',
    inputSchema: { type: 'object', properties: { folder: folderProperty, photoId: { type: 'string', description: 'evidence.photos의 id' } }, required: ['photoId'], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'save_suggestions',
    title: '제안 저장',
    description: 'CLAUDE.md의 형식대로 만든 제안을 검사하고, 오류가 없으면 ai-suggestions.json으로 저장합니다. 오류가 있으면 저장하지 않고 고칠 곳을 알려 줍니다.',
    inputSchema: {
      type: 'object',
      properties: { folder: folderProperty, suggestions: { type: 'object', description: 'kind, version, requestId, profileId, createdAt, sections, captions, notes를 담은 제안 객체' } },
      required: ['suggestions'], additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'check_suggestions',
    title: '제안 파일 검사',
    description: '폴더에 저장된 ai-suggestions.json을 앱과 같은 기준으로 검사합니다.',
    inputSchema: { type: 'object', properties: { folder: folderProperty }, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

/** The folder the server was started for: --folder, the environment, the folder above it, or the project. */
function startFolder() {
  const flag = process.argv.indexOf('--folder');
  if (flag > 0 && process.argv[flag + 1]) return resolve(process.argv[flag + 1]);
  if (process.env.RESEARCH_STUDIO_FOLDER) return resolve(process.env.RESEARCH_STUDIO_FOLDER);
  const above = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  if (isWorkFolder(above)) return above;
  return resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd());
}

function folderOf(args) {
  const folder = typeof args?.folder === 'string' && args.folder.trim() ? resolve(args.folder.trim()) : startFolder();
  if (!isWorkFolder(folder)) throw new ToolError(`‘${folder}’는 AI 작업 폴더가 아닙니다. 연구대회 작업실 앱에서 만든 폴더(project.json과 CLAUDE.md가 있는 폴더)의 절대 경로를 folder로 알려 주세요.`);
  return folder;
}

const text = value => ({ content: [{ type: 'text', text: value }] });

async function callTool(name, args) {
  if (name === 'read_project') {
    const folder = folderOf(args);
    const [guide, request] = await Promise.all([readFile(join(folder, aiFiles.guide), 'utf8').catch(() => ''), readFile(join(folder, aiFiles.request), 'utf8')]);
    return text(`폴더: ${folder}\n\n${guide}\n\n---\n${aiFiles.request}\n${request}`);
  }
  if (name === 'view_photo') {
    const folder = folderOf(args);
    const request = readAiRequest(await readFile(join(folder, aiFiles.request), 'utf8'));
    const photo = request.evidence.photos.find(item => item.id === args?.photoId);
    if (!photo) throw new ToolError('project.json의 evidence.photos에 없는 photoId입니다.');
    // Only the photo files the app wrote, never another path.
    if (!/^photos\/photo-\d{1,2}\.jpg$/.test(photo.file)) throw new ToolError('사진 파일 경로가 올바르지 않습니다.');
    const data = await readFile(join(folder, photo.file));
    return { content: [
      { type: 'text', text: `${photo.file} · ${photo.lesson || '차시 연결 없음'}${photo.caption ? ` · 지금 설명: ${photo.caption}` : ''}` },
      { type: 'image', data: data.toString('base64'), mimeType: 'image/jpeg' },
    ] };
  }
  if (name === 'save_suggestions') {
    const folder = folderOf(args);
    if (!args?.suggestions || typeof args.suggestions !== 'object') throw new ToolError('suggestions에 제안 객체를 넣으세요.');
    const body = JSON.stringify(args.suggestions, null, 2);
    const result = checkTexts(await readFile(join(folder, aiFiles.request), 'utf8'), body);
    if (!result.ok) return { ...text(`저장하지 않았습니다.\n${result.report}`), isError: true };
    await writeFile(join(folder, aiFiles.suggestions), `${body}\n`, 'utf8');
    return text(`${aiFiles.suggestions}에 저장했습니다.\n${result.report}`);
  }
  if (name === 'check_suggestions') return text((await checkFolder(folderOf(args))).report);
  return null;
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

async function handle(message) {
  const { id, method, params } = message;
  const reply = result => { if (id !== undefined) send({ jsonrpc: '2.0', id, result }); };
  const fail = (code, error) => { if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code, message: error } }); };
  switch (method) {
    case 'initialize': {
      const asked = params?.protocolVersion;
      return reply({ protocolVersion: versions.includes(asked) ? asked : versions[0], capabilities: { tools: { listChanged: false } }, serverInfo, instructions });
    }
    case 'ping': return reply({});
    case 'tools/list': return reply({ tools });
    case 'tools/call': {
      if (!tools.some(tool => tool.name === params?.name)) return fail(-32602, `알 수 없는 도구: ${params?.name}`);
      try {
        return reply(await callTool(params.name, params.arguments ?? {}));
      } catch (error) {
        const reason = error instanceof ToolError || error?.code === 'ENOENT' || error instanceof SyntaxError ? error.message : `도구를 실행하지 못했습니다: ${error?.message ?? error}`;
        return reply({ ...text(reason), isError: true });
      }
    }
    default:
      // Notifications need no answer; any other request is not one this server offers.
      if (id !== undefined && method && !method.startsWith('notifications/')) fail(-32601, `지원하지 않는 요청: ${method}`);
  }
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on('line', line => {
  if (!line.trim()) return;
  let message;
  try { message = JSON.parse(line); } catch { send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON을 읽지 못했습니다.' } }); return; }
  for (const item of Array.isArray(message) ? message : [message]) {
    handle(item).catch(error => process.stderr.write(`${error?.stack ?? error}\n`));
  }
});
