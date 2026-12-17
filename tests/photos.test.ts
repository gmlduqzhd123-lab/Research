import assert from 'node:assert/strict';
import { test } from 'node:test';
import JSZip from 'jszip';
import {
  assignPhotos,
  detectionTiles,
  exifDate,
  exportablePhotos,
  figureCaption,
  figureLimit,
  figureSize,
  fitSize,
  growBox,
  mergeBoxes,
  pixelate,
} from '../src/photos';
import {
  blankLesson,
  exampleEvidence,
  exampleResearch,
  localDraftProvider,
  pageEstimate,
  planWording,
  updateReport,
  type Evidence,
  type Lesson,
  type Photo,
} from '../src/research';
import { documentOutline } from '../src/documentOutline';
import { getProfile } from '../src/competition';
import { makeDocx } from '../src/docx';
import { makeFullBackup, parseBackup } from '../src/storage';
import { scanProject } from '../src/privacy';
import { withExif } from '../e2e/photo';

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x04, 0x00, 0x00, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9]);
const photo = (id: string, patch: Partial<Photo> = {}): Photo => ({
  id,
  lessonId: '',
  caption: '',
  takenAt: '',
  width: 1280,
  height: 960,
  masked: 0,
  checked: false,
  ...patch,
});
const ids = () => {
  let n = 0;
  return () => `new-${++n}`;
};

test('reads the day a photo was taken from its EXIF data in either byte order', () => {
  assert.equal(exifDate(withExif(jpeg, '2026-04-03')), '2026-04-03');
  assert.equal(exifDate(withExif(jpeg, '2026-11-18', false)), '2026-11-18');
  assert.equal(exifDate(jpeg), undefined);
  assert.equal(exifDate(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), undefined);
  // A damaged block or an empty camera date gives no day rather than a wrong one.
  const broken = withExif(jpeg, '2026-04-03');
  broken.fill(0xff, 20, 40);
  assert.equal(exifDate(broken), undefined);
  assert.equal(exifDate(withExif(jpeg, '0000-00-00')), undefined);
});

test('keeps the aspect ratio when shrinking a photo and never enlarges one', () => {
  assert.deepEqual(fitSize(4032, 3024), { width: 1280, height: 960 });
  assert.deepEqual(fitSize(3024, 4032), { width: 960, height: 1280 });
  assert.deepEqual(fitSize(640, 480), { width: 640, height: 480 });
});

test('links photos to lessons by day and opens a lesson record for a day without one', () => {
  const lessons: Lesson[] = [{ ...blankLesson, id: 'a', date: '2026-04-03', planned: '1차시 출발점 확인', activity: '사전 과제' }];
  const planned = ['1차시 출발점 확인', '2차시 근거 찾기', '3차시 비교와 수정', '4차시 전이와 성찰'];
  const result = assignPhotos(
    lessons,
    [
      photo('p1', { takenAt: '2026-04-03' }),
      photo('p2', { takenAt: '2026-04-10' }),
      photo('p3', { takenAt: '2026-04-10' }),
      photo('p4', { takenAt: '2026-04-08' }),
      photo('p5'),
    ],
    planned,
    ids(),
  );
  assert.equal(result.created, 2);
  // New records follow the days in order and take the next planned lessons.
  assert.deepEqual(
    result.lessons.map(item => [item.date, item.planned]),
    [
      ['2026-04-03', '1차시 출발점 확인'],
      ['2026-04-08', '2차시 근거 찾기'],
      ['2026-04-10', '3차시 비교와 수정'],
    ],
  );
  assert.equal(result.lessons[1].activity, '');
  assert.deepEqual(
    result.photos.map(item => item.lessonId),
    ['a', 'new-2', 'new-2', 'new-1', ''],
  );
  // A photo the teacher already linked keeps its lesson.
  assert.equal(assignPhotos(lessons, [photo('p6', { takenAt: '2026-04-09', lessonId: 'a' })], planned, ids()).created, 0);
});

test('covers an area with coarse single-colour blocks and leaves the rest', () => {
  const width = 32,
    height = 16;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) data.set([i % 251, (i * 7) % 253, (i * 13) % 255, 255], i * 4);
  const before = data.slice();
  pixelate(data, width, height, { x: 0, y: 0, w: 16, h: 16 });
  const at = (x: number, y: number) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
  // Within one block every pixel has the same colour.
  assert.deepEqual(at(0, 0), at(5, 5));
  assert.notDeepEqual(at(0, 0), [...before.slice(0, 4)]);
  // Outside the area nothing changes.
  assert.deepEqual([...data.slice(16 * 4, 32 * 4)], [...before.slice(16 * 4, 32 * 4)]);
});

test('searches overlapping tiles and keeps one box per face', () => {
  const tiles = detectionTiles(1200, 900);
  assert.equal(tiles.length, 1 + 4 + 9 + 16);
  assert.ok(tiles.every(tile => tile.x >= 0 && tile.y >= 0 && tile.x + tile.w <= 1200 && tile.y + tile.h <= 900));
  const merged = mergeBoxes([
    { x: 100, y: 100, w: 50, h: 50 },
    { x: 104, y: 102, w: 48, h: 50 },
    { x: 400, y: 100, w: 50, h: 50 },
  ]);
  assert.equal(merged.length, 2);
  assert.deepEqual(growBox({ x: 10, y: 10, w: 40, h: 40 }, 100, 45), { x: 0, y: 0, w: 60, h: 45 });
});

test('shows only checked photos with consent, in lesson order, and adds them to the page estimate', () => {
  const research = { ...exampleResearch, count: '24' };
  const evidence = exampleEvidence('field-national-70-2026');
  const lessons = evidence.lessons;
  const photos = [
    photo('late', { lessonId: lessons[2].id, checked: true, caption: '모둠 발표' }),
    photo('early', { lessonId: lessons[0].id, checked: true }),
    photo('unchecked', { lessonId: lessons[1].id }),
  ];
  assert.deepEqual(exportablePhotos({ ...evidence, photos }), []);
  const withPhotos: Evidence = { ...evidence, photos, photoConsent: true };
  assert.deepEqual(
    exportablePhotos(withPhotos).map(item => item.id),
    ['early', 'late'],
  );
  assert.equal(
    exportablePhotos({ ...withPhotos, photos: Array.from({ length: 20 }, (_, i) => photo(`p${i}`, { checked: true })) }).length,
    figureLimit,
  );

  const draft = localDraftProvider.generate(research, withPhotos, 'field-national-70-2026');
  const practice = draft.report.find(section => section.id === 'practice')!;
  assert.match(practice.paragraphs.join(' '), /수업 장면 사진 2장을 차시 순서로 실었다\(\[그림 1\]~\[그림 2\]\)/);
  const blocks = documentOutline(draft, 'report', 'field-national-70-2026').blocks;
  const figures = blocks.filter(block => block.type === 'image');
  assert.equal(figures.length, 2);
  assert.match(figures[1].type === 'image' ? figures[1].caption : '', /^\[그림 2\] .+\(2026\. \d+\. \d+\.\) · 모둠 발표$/);
  // Photos follow the lesson log table and come before the results.
  const practiceTable = blocks.findIndex(block => block.type === 'table' && block.table.title === practice.table!.title);
  assert.equal(
    blocks.findIndex(block => block.type === 'image'),
    practiceTable + 1,
  );
  assert.equal(
    documentOutline(draft, 'plan', 'field-national-70-2026').blocks.some(block => block.type === 'image'),
    false,
  );

  const plain = localDraftProvider.generate(research, evidence, 'field-national-70-2026');
  const profile = getProfile('field-national-70-2026');
  assert.ok(pageEstimate(profile, draft)!.estimate > pageEstimate(profile, plain)!.estimate + 0.5);
  // Removing consent takes the photos out when the report takes in the evidence again.
  const updated = updateReport(draft, { ...withPhotos, photoConsent: false }, 'field-national-70-2026');
  assert.equal(
    documentOutline(updated, 'report', 'field-national-70-2026').blocks.some(block => block.type === 'image'),
    false,
  );
});

test('captions name the lesson and its day, and fit the photo into 120 by 85 mm', () => {
  const lessons: Lesson[] = [{ ...blankLesson, id: 'a', date: '2026-04-03', planned: '2차시 근거 찾기' }];
  assert.equal(
    figureCaption(photo('p', { lessonId: 'a', caption: '  증거 카드   고르기 ' }), 3, lessons),
    '[그림 3] 2차시 근거 찾기(2026. 4. 3.) · 증거 카드 고르기',
  );
  assert.equal(figureCaption(photo('p'), 1, lessons), '[그림 1] 수업 장면');
  assert.deepEqual(figureSize({ width: 1280, height: 960 }), { width: 113.3, height: 85 });
  assert.deepEqual(figureSize({ width: 1280, height: 400 }), { width: 120, height: 37.5 });
});

test('puts photos into the Word file as embedded JPEG pictures', async () => {
  const evidence = exampleEvidence('field-national-70-2026');
  const withPhotos: Evidence = {
    ...evidence,
    photoConsent: true,
    photos: [photo('a', { lessonId: evidence.lessons[0].id, checked: true }), photo('b', { checked: true })],
  };
  const draft = localDraftProvider.generate(exampleResearch, withPhotos, 'field-national-70-2026');
  const zip = await JSZip.loadAsync(
    await (await makeDocx(draft, 'report', 'field-national-70-2026', new Map([['a', jpeg]]))).arrayBuffer(),
  );
  assert.deepEqual([...(await zip.file('word/media/photo1.jpeg')!.async('uint8array'))], [...jpeg]);
  assert.equal(zip.file('word/media/photo2.jpeg'), null);
  const document = await zip.file('word/document.xml')!.async('string');
  assert.match(document, /<a:blip r:embed="rIdImage1"\/>/);
  assert.match(document, /\[그림 2\] 수업 장면 \(사진 파일을 찾지 못해 넣지 못함\)/);
  assert.match(
    await zip.file('word/_rels/document.xml.rels')!.async('string'),
    /Id="rIdImage1" Type="[^"]+\/image" Target="media\/photo1\.jpeg"/,
  );
  assert.match(await zip.file('[Content_Types].xml')!.async('string'), /Extension="jpeg" ContentType="image\/jpeg"/);
});

test('backups keep photo descriptions, reject malformed ones and open without them', () => {
  const evidence = {
    ...exampleEvidence('field-national-70-2026'),
    photoConsent: true,
    photos: [photo('a', { takenAt: '2026-04-03', caption: '모둠 활동', masked: 2, checked: true })],
  };
  const project = {
    version: 2,
    profileId: 'field-national-70-2026',
    profileRevision: 'x',
    inputs: { ...exampleResearch, method: '1단계: 실태 조사' },
    evidence,
    draft: null,
    history: [],
    ignoredFindings: [],
    name: '',
  };
  const restored = parseBackup(JSON.stringify({ ...project, photoFiles: { a: 'data:image/jpeg;base64,/9g=' } }));
  assert.deepEqual(restored.evidence.photos, evidence.photos);
  assert.equal(restored.inputs.method, '1단계: 실태 조사');
  assert.equal('photoFiles' in restored, false);
  for (const bad of [{ width: 0 }, { takenAt: '어제' }, { checked: 'yes' }, { caption: 'x'.repeat(201) }, { masked: -1 }]) {
    assert.throws(() =>
      parseBackup(JSON.stringify({ ...project, evidence: { ...evidence, photos: [{ ...evidence.photos[0], ...bad }] } })),
    );
  }
  assert.throws(() =>
    parseBackup(JSON.stringify({ ...project, evidence: { ...evidence, photos: Array.from({ length: 25 }, (_, i) => photo(`p${i}`)) } })),
  );
  assert.match(makeFullBackup([restored], '2026-12-15T00:00:00Z', { a: 'data:image/jpeg;base64,/9g=' }), /"photoFiles"/);
  assert.doesNotMatch(makeFullBackup([restored], '2026-12-15T00:00:00Z'), /"photoFiles"/);
});

test('flags identifying details in photo captions and imported method text', () => {
  const evidence = { ...exampleEvidence('field-national-70-2026'), photos: [photo('a', { caption: '김민수 학생 발표 장면' })] };
  const findings = scanProject({ ...exampleResearch, method: '순천시 소재 학교에서 운영' }, evidence, null, {
    plan: '계획서',
    report: '보고서',
  });
  assert.ok(findings.some(item => item.where === '수업 사진 1 설명'));
  assert.ok(findings.some(item => item.where === '연구 정보 · 연구 방법·절차'));
});

test('carries the method text into plan and report and flags its plan wording in the report', () => {
  const draft = localDraftProvider.generate(
    { ...exampleResearch, method: '1단계에서 사전 검사를 실시할 것이다.\n2단계에서 수업을 운영하고자 한다.' },
    exampleEvidence('field-national-70-2026'),
    'field-national-70-2026',
  );
  assert.ok(draft.plan.find(section => section.id === 'design')!.paragraphs.includes('1단계에서 사전 검사를 실시할 것이다.'));
  assert.ok(draft.report.find(section => section.id === 'method')!.paragraphs.includes('2단계에서 수업을 운영하고자 한다.'));
  assert.deepEqual(
    planWording(draft)
      .filter(item => item.sectionId === 'method')
      .map(item => item.match),
    ['실시할 것이다', '운영하고자 한다'],
  );
});
