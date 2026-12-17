import { expect, type Download, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';

/** Opens a contest from the picker; without an edition, the 2026 card of a contest that has two. */
export async function startContest(page: Page, title: string, edition = '2026') {
  await page.goto('./');
  await expect(page.locator('#contest-picker')).toBeVisible();
  await contestCard(page, title, edition).click();
  await expect(page.locator('.contest-name strong')).toHaveText(title);
}

export const contestCard = (page: Page, title: string, edition = '2026') =>
  page.locator('.contest-card', { hasText: title }).filter({ hasText: edition });

export async function makeExampleDraft(page: Page) {
  await page.getByRole('button', { name: '예시 불러오기' }).click();
  await page.getByRole('button', { name: /초안 만들기/ }).click();
  await expect(page.locator('#document-content')).toBeVisible();
}

export async function goToStep(page: Page, label: RegExp) {
  await page.locator('nav.steps').getByRole('button', { name: label }).click();
}

export async function recordEvidence(page: Page) {
  await goToStep(page, /실행·근거/);
  await page.getByRole('button', { name: '+ 기록 추가' }).click();
  await page.locator('#lesson-0-date').fill('2026-11-18');
  await page.locator('#lesson-0-activity').fill('가상 근거 비교 활동');
  await page.locator('#lesson-0-observation').fill('근거를 들어 설명을 고친 모둠이 늘었다.');
  await page.getByRole('button', { name: '+ 지표 추가' }).click();
  await page.getByLabel('측정 지표').first().fill('가상 설명 점수');
  await page.getByLabel('단위').first().fill('점');
  await page.getByLabel('사전 값').first().fill('2.1');
  await page.getByLabel('사전 유효 인원').first().fill('24');
  await page.getByLabel('사후 값').first().fill('3.0');
  await page.getByLabel('사후 유효 인원').first().fill('24');
  await page
    .getByLabel(/같은 학생을 동일한 지표/)
    .first()
    .check();
  await page.locator('#apply-evidence').click();
  await expect(page.locator('#evidence-confirmation')).toBeVisible();
}

export async function download(page: Page, trigger: () => Promise<void>): Promise<Buffer> {
  const [file]: [Download, void] = await Promise.all([page.waitForEvent('download'), trigger()]);
  return readFile(await file.path());
}

/**
 * The package rules 한글 relies on beyond well-formed XML: `mimetype` stored first and uncompressed,
 * every manifest and container path present, every picture and style reference resolving, item counts
 * in the header matching their lists, and no stray image files.
 */
export async function checkHwpxStructure(page: Page, bytes: Buffer, zip: JSZip) {
  expect(bytes.readUInt32LE(0), 'local file header').toBe(0x04034b50);
  expect(bytes.readUInt16LE(8), 'mimetype is stored, not compressed').toBe(0);
  expect(bytes.subarray(30, 30 + bytes.readUInt16LE(26)).toString('latin1'), 'mimetype comes first').toBe('mimetype');
  const text = async (name: string) => (await zip.file(name)?.async('string')) ?? '';
  const attrs = (source: string, element: string, name: string) =>
    [...source.matchAll(new RegExp(`<(?:\\w+:)?${element}\\b[^>]*?\\s${name}="([^"]*)"`, 'g'))].map(match => match[1]);
  const container = await text('META-INF/container.xml');
  for (const path of attrs(container, 'rootfile', 'full-path')) expect(zip.file(path), `container path ${path}`).not.toBeNull();
  const manifest = await text('Contents/content.hpf');
  const ids = attrs(manifest, 'item', 'id');
  const hrefs = attrs(manifest, 'item', 'href');
  for (const href of hrefs) expect(zip.file(href), `manifest path ${href}`).not.toBeNull();
  for (const ref of attrs(manifest, 'itemref', 'idref')) expect(ids, `spine item ${ref}`).toContain(ref);
  const section = await text('Contents/section0.xml');
  for (const ref of attrs(section, 'img', 'binaryItemIDRef')) {
    expect(ids, `picture ${ref} in manifest`).toContain(ref);
    expect(manifest, `picture ${ref} embedded`).toMatch(
      new RegExp(`id="${ref}" href="BinData/[^"]+" media-type="image/jpeg" isEmbeded="1"`),
    );
  }
  const images = Object.keys(zip.files).filter(name => name.startsWith('BinData/') && !zip.files[name].dir);
  for (const image of images) expect(hrefs, `${image} listed in manifest`).toContain(image);
  const header = await text('Contents/header.xml');
  for (const [ref, element] of [
    ['charPrIDRef', 'charPr'],
    ['paraPrIDRef', 'paraPr'],
    ['borderFillIDRef', 'borderFill'],
    ['styleIDRef', 'style'],
  ] as const) {
    const defined = new Set(attrs(header, element, 'id'));
    for (const value of new Set(attrs(section, '[a-zA-Z]+', ref)))
      expect(defined.has(value), `${ref}="${value}" defined in header`).toBe(true);
  }
  const counts = await page.evaluate(
    source =>
      [...new DOMParser().parseFromString(source, 'application/xml').querySelectorAll('[itemCnt]')].map(node => ({
        name: node.localName,
        declared: Number(node.getAttribute('itemCnt')),
        actual: node.children.length,
      })),
    header,
  );
  for (const count of counts) expect(count.actual, `${count.name} itemCnt`).toBe(count.declared);
}

/** Opens an exported HWPX and checks the package and that every XML part parses in the browser. */
export async function readHwpx(page: Page, bytes: Buffer) {
  const zip = await JSZip.loadAsync(bytes);
  expect(await zip.file('mimetype')?.async('string')).toBe('application/hwp+zip');
  await checkHwpxStructure(page, bytes, zip);
  const parts = Object.keys(zip.files).filter(name => name.endsWith('.xml') || name.endsWith('.hpf'));
  for (const name of parts) {
    const text = await zip.file(name)!.async('string');
    const parsed = await page.evaluate(
      source => new DOMParser().parseFromString(source, 'application/xml').getElementsByTagName('parsererror').length,
      text,
    );
    expect(parsed, name).toBe(0);
  }
  // Document properties carry no placeholder or personal text.
  const properties = await zip.file('Contents/content.hpf')!.async('string');
  expect(properties).not.toContain('content="text"');
  expect(properties).toMatch(/name="creator" content=""/);
  const section = await zip.file('Contents/section0.xml')!.async('string');
  // Paragraphs of the document body in order: page breaks and tables are marked so layout changes show too.
  const body = await page.evaluate(source => {
    const root = new DOMParser().parseFromString(source, 'application/xml').documentElement;
    const texts = (node: Element) => [...node.getElementsByTagNameNS('*', 't')].map(item => item.textContent ?? '');
    return [...root.children]
      .filter(node => node.localName === 'p')
      .map(node => {
        const table = node.getElementsByTagNameNS('*', 'tbl')[0];
        const rows = table ? [...table.children].filter(child => child.localName === 'tr').map(row => texts(row).join(' | ')) : [];
        const own = table ? '' : texts(node).join('');
        return `${node.getAttribute('pageBreak') === '1' ? '[쪽 나눔] ' : ''}${table ? `[표]\n${rows.join('\n')}` : own}`;
      })
      .join('\n');
  }, section);
  return { section, body, preview: await zip.file('Preview/PrvText.txt')!.async('string') };
}

/** Opens an exported DOCX, checks every part parses and the author is empty, and returns its body in the HWPX body format. */
export async function readDocx(page: Page, bytes: Buffer) {
  const zip = await JSZip.loadAsync(bytes);
  for (const name of Object.keys(zip.files).filter(item => /\.(xml|rels)$/.test(item))) {
    const text = await zip.file(name)!.async('string');
    const parsed = await page.evaluate(
      source => new DOMParser().parseFromString(source, 'application/xml').getElementsByTagName('parsererror').length,
      text,
    );
    expect(parsed, name).toBe(0);
  }
  expect(await zip.file('docProps/core.xml')!.async('string')).toContain('<dc:creator></dc:creator>');
  const document = await zip.file('word/document.xml')!.async('string');
  return page.evaluate(source => {
    const body = new DOMParser().parseFromString(source, 'application/xml').getElementsByTagNameNS('*', 'body')[0];
    const texts = (node: Element) => [...node.getElementsByTagNameNS('*', 't')].map(item => item.textContent ?? '');
    const out: string[] = [];
    const children = [...body.children];
    children.forEach((node, index) => {
      if (node.localName === 'tbl') {
        // The table title stays a paragraph of its own, as in the HWPX file; the blank paragraph after the table is skipped below.
        const rows = [...node.children].filter(child => child.localName === 'tr').map(row => texts(row).join(' | '));
        out.push(`[표]\n${rows.join('\n')}`);
      } else if (node.localName === 'p') {
        if (children[index - 1]?.localName === 'tbl' && !texts(node).join('')) return;
        out.push(`${node.getElementsByTagNameNS('*', 'pageBreakBefore').length ? '[쪽 나눔] ' : ''}${texts(node).join('')}`);
      }
    });
    return out.join('\n');
  }, document);
}

/** Every stored project as JSON, to wait until a change has reached IndexedDB rather than trusting the save label. */
export function storedProjects(page: Page) {
  return page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const open = indexedDB.open('elementary-research-studio-v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const request = open.result.transaction('project', 'readonly').objectStore('project').getAll();
          request.onsuccess = () => {
            open.result.close();
            resolve(JSON.stringify(request.result));
          };
          request.onerror = () => reject(request.error);
        };
      }),
  );
}
