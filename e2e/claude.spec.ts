import { expect, test, type Page } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import JSZip from 'jszip';
import { download, goToStep, makeExampleDraft, startContest } from './helpers';

const folderName = '전국현장교육연구대회 AI 작업';

/** Chrome's folder picker cannot be driven in a test, so it hands out the page's private file system instead. */
const privateFolders = (page: Page) =>
  page.addInitScript(() => {
    (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker = () =>
      navigator.storage.getDirectory();
  });

/** Every file the app wrote into the work folder, as text or bytes. */
const folderFiles = (page: Page) =>
  page.evaluate(async name => {
    const out: Record<string, number[]> = {};
    const walk = async (directory: FileSystemDirectoryHandle, prefix: string) => {
      for await (const [entry, handle] of (directory as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) {
        if (handle.kind === 'directory') await walk(handle as FileSystemDirectoryHandle, `${prefix}${entry}/`);
        else out[`${prefix}${entry}`] = [...new Uint8Array(await (await (handle as FileSystemFileHandle).getFile()).arrayBuffer())];
      }
    };
    await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle(name), '');
    return out;
  }, folderName);

const writeSuggestions = (page: Page, text: string) =>
  page.evaluate(
    async ([name, body]) => {
      const folder = await (await navigator.storage.getDirectory()).getDirectoryHandle(name);
      const writable = await (await folder.getFileHandle('ai-suggestions.json', { create: true })).createWritable();
      await writable.write(body);
      await writable.close();
    },
    [folderName, text] as const,
  );

/** A drawn picture with no people in it, as a camera would save it. */
async function drawnPhoto(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 600;
    const g = canvas.getContext('2d')!;
    g.fillStyle = 'hsl(200 60% 70%)';
    g.fillRect(0, 0, 800, 600);
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  });
  return Buffer.from(data, 'base64');
}

/** Talks to the MCP server the way Claude does: one JSON-RPC message per line. */
async function mcp(script: string, messages: object[]) {
  const child = spawn(process.execPath, [script], { stdio: ['pipe', 'pipe', 'pipe'] });
  const replies: Record<string, unknown>[] = [];
  let buffer = '';
  child.stdout.on('data', chunk => {
    buffer += chunk;
    for (let at = buffer.indexOf('\n'); at >= 0; at = buffer.indexOf('\n')) {
      replies.push(JSON.parse(buffer.slice(0, at)));
      buffer = buffer.slice(at + 1);
    }
  });
  const wanted = messages.filter(message => 'id' in message).length;
  for (const message of messages) child.stdin.write(`${JSON.stringify(message)}\n`);
  await expect.poll(() => replies.length, { timeout: 15_000 }).toBe(wanted);
  child.kill();
  return replies;
}

test('AI 작업 폴더를 만들고, Claude의 제안을 검사·반영한 뒤 확인해야 내려받는다', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', item => {
    if (!/^(http:\/\/127\.0\.0\.1:4173\/|blob:|data:)/.test(item.url())) outside.push(item.url());
  });
  await privateFolders(page);
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /실행·근거/);
  await page
    .locator('input[aria-label="수업 사진 파일"]')
    .setInputFiles({ name: 'room.jpg', mimeType: 'image/jpeg', buffer: await drawnPhoto(page) });
  await page.locator('#photo-consent').check();
  await page.locator('#photo-0-checked').check();
  await page.locator('#apply-evidence').click();
  await goToStep(page, /점검·출력/);

  await page.locator('#ai-export').click();
  await expect(page.getByRole('dialog')).toContainText('Anthropic 서버에서 처리됩니다');
  await page.getByRole('dialog').getByRole('button', { name: '폴더 고르기' }).click();
  await expect(page.locator('#ai-status')).toContainText(`‘${folderName}’ 폴더에 AI 작업 파일을 썼습니다. 사진 1장을 함께 넣었습니다.`);
  await expect(page.locator('#ai-export')).toHaveText(`‘${folderName}’에 다시 쓰기`);

  const files = await folderFiles(page);
  const text = (path: string) => Buffer.from(files[path]).toString('utf8');
  expect(Object.keys(files).sort()).toEqual([
    '.claude/settings.json',
    'CLAUDE.md',
    'photos/photo-1.jpg',
    'project.json',
    'tools/research-studio-check.mjs',
    'tools/research-studio-mcp.mjs',
    '읽어 주세요.txt',
  ]);
  const request = JSON.parse(text('project.json'));
  expect(request.kind).toBe('research-studio-ai-request');
  expect(text('CLAUDE.md')).toContain(request.id);
  expect(request.evidence.photos).toHaveLength(1);

  // The folder works on its own: the check tool and the MCP server run from it with Node.js.
  const local = mkdtempSync(join(tmpdir(), 'research-ai-'));
  for (const [path, bytes] of Object.entries(files)) {
    mkdirSync(dirname(join(local, path)), { recursive: true });
    writeFileSync(join(local, path), Buffer.from(bytes));
  }
  const missing = spawnSync(process.execPath, [join(local, 'tools/research-studio-check.mjs')], { encoding: 'utf8' });
  expect(missing.status).toBe(1);
  expect(missing.stdout).toContain('ai-suggestions.json이 아직 없습니다');

  const practice = request.documents.report.find((item: { id: string }) => item.id === 'practice');
  const suggestions = {
    kind: 'research-studio-ai-suggestions',
    version: 1,
    requestId: request.id,
    profileId: request.profileId,
    createdAt: '2026-12-15T10:00:00Z',
    sections: [
      {
        kind: 'report',
        id: 'practice',
        base: practice.base,
        paragraphs: ['네 차시 동안 학생들은 모둠별로 근거 카드를 비교하며 서로의 의견을 들었다.', '교사는 차시마다 질문 순서를 다듬었다.'],
        reason: '실행 기록의 관찰을 과거형으로 정리',
      },
    ],
    captions: [{ photoId: request.evidence.photos[0].id, caption: '모둠별로 근거 카드를 비교하는 장면' }],
    notes: [{ kind: 'report', sectionId: 'results', text: '사후 검사 유효 인원을 선생님이 확인해 주세요.' }],
  };
  const replies = await mcp(join(local, 'tools/research-studio-mcp.mjs'), [
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } },
    },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'read_project', arguments: {} } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'view_photo', arguments: { photoId: request.evidence.photos[0].id } } },
    {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'save_suggestions',
        arguments: { suggestions: { ...suggestions, sections: [{ ...suggestions.sections[0], base: 'wrong' }] } },
      },
    },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'save_suggestions', arguments: { suggestions } } },
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'read_project', arguments: { folder: tmpdir() } } },
    { jsonrpc: '2.0', id: 8, method: 'ping' },
  ]);
  const byId = (n: number) =>
    replies.find(reply => reply.id === n) as {
      result: {
        content: { type: string; text?: string; mimeType?: string }[];
        isError?: boolean;
        protocolVersion?: string;
        tools?: { name: string }[];
      };
    };
  expect(byId(1).result.protocolVersion).toBe('2025-06-18');
  expect(byId(2).result.tools!.map(tool => tool.name)).toEqual(['read_project', 'view_photo', 'save_suggestions', 'check_suggestions']);
  expect(byId(3).result.content[0].text).toContain('사실을 만들지 마세요');
  expect(byId(4).result.content[1]).toMatchObject({ type: 'image', mimeType: 'image/jpeg' });
  expect(byId(5).result.isError).toBe(true);
  expect(byId(5).result.content[0].text).toContain('저장하지 않았습니다');
  expect(byId(6).result.content[0].text).toContain('ai-suggestions.json에 저장했습니다');
  expect(byId(7).result.isError).toBe(true);
  expect(byId(8)).toMatchObject({ result: {} });
  const checked = spawnSync(process.execPath, [join(local, 'tools/research-studio-check.mjs')], { encoding: 'utf8' });
  expect(checked.status).toBe(0);
  expect(checked.stdout).toContain('오류 0건');
  expect(existsSync(join(local, 'ai-suggestions.json'))).toBe(true);

  // The teacher brings the answer back from the folder.
  await writeSuggestions(page, readFileSync(join(local, 'ai-suggestions.json'), 'utf8'));
  await page.locator('#ai-load').click();
  const review = page.locator('dialog.ai-review');
  await expect(review).toBeVisible();
  await expect(review.locator('#ai-sections')).toContainText('실행 기록의 관찰을 과거형으로 정리');
  await expect(review.locator('#ai-captions')).toContainText('모둠별로 근거 카드를 비교하는 장면');
  await expect(review.locator('#ai-notes')).toContainText('사후 검사 유효 인원');
  await review.locator('#ai-review-apply').click();

  // The section opens marked, and the report waits for the teacher's check.
  await expect(page.locator('#ai-box')).toContainText('Claude가 제안한 문장입니다');
  await expect(page.locator('#document-content')).toHaveValue(/모둠별로 근거 카드를 비교하며/);
  await expect(page.locator('.outline button .outline-ai')).toHaveCount(1);
  await goToStep(page, /점검·출력/);
  await expect(page.locator('.download-item').nth(1).locator('button')).toBeDisabled();
  await expect(page.locator('.download-item').nth(1)).toContainText('AI 제안 확인 필요 1절');
  await expect(page.locator('#ai-text-check')).toContainText('AI 제안 확인');
  await page.locator('#ai-pending').getByRole('button').first().click();
  await page.locator('#ai-confirm').click();
  await expect(page.locator('#ai-box')).toHaveCount(0);
  await page.locator('.outline button').nth(3).click();
  await expect(page.locator('#peer-comments')).toContainText('Claude(AI)');
  await goToStep(page, /점검·출력/);
  await expect(page.locator('.download-item').nth(1).locator('button')).toBeEnabled();
  // The AI log keeps what was done, and the statement names only the checked section.
  await expect(page.locator('#ai-log')).toContainText('확인 후 남긴 절 1개 · 확인 중 0개 · 버린 절 0개');
  await expect(page.locator('#ai-statement')).toContainText('생성형 AI(Claude)는 현장교육연구보고서의 ‘');
  await expect(page.locator('#ai-statement')).toContainText(
    '‘문제 해결과 수업 실천’ 절 문장 다듬기와 수업 사진 설명 1건에 참고로 활용했으며',
  );

  // Writing the folder again sets Claude's earlier answer aside, so it is not read as the new one.
  await page.locator('#ai-export').click();
  await page.getByRole('dialog').getByRole('button', { name: '다시 쓰기' }).click();
  await expect(page.locator('#ai-status')).toContainText('ai-suggestions-이전.json으로 이름을 바꿔 두었습니다');
  const again = await folderFiles(page);
  expect(Object.keys(again)).toContain('ai-suggestions-이전.json');
  expect(Object.keys(again)).not.toContain('ai-suggestions.json');
  expect(Buffer.from(again['CLAUDE.md']).toString('utf8')).toContain('ai-suggestions-이전.json');
  await page.locator('#ai-load').click();
  await expect(page.locator('#ai-status')).toContainText('아직 ai-suggestions.json이 없습니다');
  expect(outside).toEqual([]);
});

test('설치 없이 Claude 채팅에 요청을 붙여넣고, 받은 답을 붙여넣어 반영하고, AI 제안을 버릴 수 있다', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /점검·출력/);
  // This browser can write to a folder, so the chat way waits behind ‘다른 방법’.
  await expect(page.locator('#ai-chat-copy')).toBeHidden();
  await page.locator('.ai-other > summary').click();
  await page.locator('#ai-chat-copy').click();
  await expect(page.getByRole('dialog')).toContainText('사진은 넣지 않습니다');
  await page.getByRole('dialog').getByRole('button', { name: '복사하기' }).click();
  await expect(page.locator('#ai-status')).toContainText('채팅용 요청을 복사했습니다');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('Claude 채팅 요청');
  const request = JSON.parse(copied.slice(copied.lastIndexOf('```json') + 7, copied.lastIndexOf('```')));
  expect(request.evidence.photos).toEqual([]);
  const practice = request.documents.report.find((item: { id: string }) => item.id === 'practice');
  const original = practice.paragraphs.join('\n\n');
  const answer = {
    kind: 'research-studio-ai-suggestions',
    version: 1,
    requestId: request.id,
    profileId: request.profileId,
    createdAt: '2026-12-15T12:00:00Z',
    sections: [
      {
        kind: 'report',
        id: 'practice',
        base: practice.base,
        paragraphs: ['네 차시 동안 학생들은 모둠별로 의견을 나누었다.'],
        reason: '과거형 정리',
      },
    ],
    captions: [],
    notes: [],
  };
  // The answer as a chat gives it: a few words, then the JSON block.
  await page
    .getByLabel('Claude의 답 붙여넣기')
    .fill(`보고서 실천 절의 말투를 고쳤습니다.\n\n\`\`\`json\n${JSON.stringify(answer, null, 2)}\n\`\`\`\n앱에 붙여넣어 확인해 주세요.`);
  await page.locator('#ai-chat-read').click();
  const review = page.locator('dialog.ai-review');
  await expect(review.locator('#ai-sections')).toContainText('과거형 정리');
  await expect(review).not.toContainText('이전 폴더에 대한 제안');
  await review.locator('#ai-review-apply').click();
  await expect(page.locator('#document-content')).toHaveValue('네 차시 동안 학생들은 모둠별로 의견을 나누었다.');

  // Throwing the suggestion away brings back the text from before it, not a fresh automatic text.
  await page.locator('#ai-discard').click();
  await page.getByRole('dialog').getByRole('button', { name: '버리기' }).click();
  await expect(page.locator('#document-content')).toHaveValue(original);
  await expect(page.locator('#ai-box')).toHaveCount(0);
  await expect(page.locator('.outline button .outline-ai')).toHaveCount(0);
  await goToStep(page, /점검·출력/);
  await expect(page.locator('.download-item').nth(1).locator('button')).toBeEnabled();
  await expect(page.locator('#ai-log')).toContainText('확인 후 남긴 절 0개 · 확인 중 0개 · 버린 절 1개');
  await expect(page.locator('#ai-statement')).toHaveCount(0);

  // Text that holds no suggestions says so, and a browser that will not copy shows the request instead.
  await page.locator('.ai-other > summary').click();
  await page.getByLabel('Claude의 답 붙여넣기').fill('고쳤습니다!');
  await page.locator('#ai-chat-read').click();
  await expect(page.locator('#ai-status')).toContainText('AI 제안(JSON)을 찾지 못했습니다');
  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('denied'));
  });
  await page.locator('#ai-chat-copy').click();
  await page.getByRole('dialog').getByRole('button', { name: '복사하기' }).click();
  await expect(page.locator('#ai-chat-request')).toHaveValue(/Claude 채팅 요청/);
});

test('폴더에 쓸 수 없는 브라우저는 ZIP으로 내려받고, 제안 파일을 직접 고른다', async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker;
  });
  await startContest(page, '전국현장교육연구대회');
  await makeExampleDraft(page);
  await goToStep(page, /점검·출력/);
  // Without folder access the chat way comes first; the ZIP waits behind ‘다른 방법’.
  await expect(page.locator('#ai-chat-copy')).toBeVisible();
  await page.locator('.ai-other > summary').click();
  await expect(page.locator('#ai-export')).toHaveText('AI 작업 파일(ZIP) 내려받기');
  const bytes = await download(page, async () => {
    await page.locator('#ai-export').click();
    await page.getByRole('dialog').getByRole('button', { name: 'ZIP 내려받기' }).click();
  });
  const zip = await JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files)
    .filter(name => !name.endsWith('/'))
    .sort();
  expect(names).toEqual(
    [
      '.claude/settings.json',
      'CLAUDE.md',
      'project.json',
      'tools/research-studio-check.mjs',
      'tools/research-studio-mcp.mjs',
      '읽어 주세요.txt',
    ]
      .map(name => `${folderName}/${name}`)
      .sort(),
  );
  const request = JSON.parse(await zip.file(`${folderName}/project.json`)!.async('string'));
  await expect(page.locator('#ai-status')).toContainText('.zip’을 내려받았습니다');

  // A file with mistakes is refused with what to fix; a good one opens for review.
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#ai-pick').click();
  await (
    await chooser
  ).setFiles({
    name: 'ai-suggestions.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        kind: 'research-studio-ai-suggestions',
        version: 1,
        requestId: request.id,
        profileId: request.profileId,
        createdAt: 'now',
        sections: [{ kind: 'report', id: 'practice', paragraphs: [] }],
      }),
    ),
  });
  await expect(page.locator('#ai-status')).toContainText('고칠 곳이 있어 읽지 못했습니다');
  const notes = {
    kind: 'research-studio-ai-suggestions',
    version: 1,
    requestId: 'older-folder',
    profileId: request.profileId,
    createdAt: '2026-12-15T10:00:00Z',
    notes: [{ kind: 'plan', sectionId: 'need', text: '학생 실태의 근거 자료를 덧붙이면 좋겠습니다.' }],
  };
  // The project menu's backup import recognises the file too.
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'ai-suggestions.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(notes)) });
  const review = page.locator('dialog.ai-review');
  await expect(review).toContainText('이전 폴더에 대한 제안입니다');
  await review.locator('#ai-review-apply').click();
  await expect(page.locator('.inline-note').filter({ hasText: 'AI 제안을 반영했습니다: 검토 의견 1건.' })).toBeVisible();
});

test('플러그인에 넣은 도구는 이번 빌드와 같고, 마켓플레이스 이름이 맞는다', async () => {
  const built = (name: string) => readFileSync(join('dist/claude', name), 'utf8');
  const plugin = (name: string) => readFileSync(join('plugins/research-studio/server', name), 'utf8');
  // After changing src/aiCheck.ts or src/aiTool.ts, run `npm run plugin:sync` and commit the result.
  expect(plugin('research-studio-check.mjs')).toBe(built('research-studio-check.mjs'));
  expect(plugin('research-studio-mcp.mjs')).toBe(built('research-studio-mcp.mjs'));
  const marketplace = JSON.parse(readFileSync('.claude-plugin/marketplace.json', 'utf8'));
  const manifest = JSON.parse(readFileSync('plugins/research-studio/.claude-plugin/plugin.json', 'utf8'));
  expect(marketplace.plugins[0].name).toBe(manifest.name);
  expect(existsSync(join(marketplace.plugins[0].source, '.mcp.json'))).toBe(true);
  expect(JSON.parse(readFileSync('plugins/research-studio/.mcp.json', 'utf8')).mcpServers['research-studio'].args[0]).toBe(
    '${CLAUDE_PLUGIN_ROOT}/server/research-studio-mcp.mjs',
  );
});
