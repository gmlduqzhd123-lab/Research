import type { Evidence, Lesson, Photo } from './research';

/** Photos a project keeps, and photos a report shows. */
export const photoLimit = 24;
export const figureLimit = 12;
/** Long side of a stored photo, in pixels. Large enough to print at 12 cm, small enough for backups. */
export const photoSide = 1280;
const lessonLimit = 40;

const validDay = (day = '') => /^\d{4}-\d{2}-\d{2}$/.test(day);

/**
 * The day a JPEG was taken, from its EXIF data (DateTimeOriginal, then DateTimeDigitized, then
 * DateTime), as YYYY-MM-DD. Undefined when the file has no readable date.
 */
export function exifDate(bytes: Uint8Array): string | undefined {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return undefined;
    const marker = bytes[offset + 1];
    // Start of scan: the image data follows and no more metadata segments come.
    if (marker === 0xda || marker === 0xd9) return undefined;
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2) return undefined;
    const start = offset + 4;
    if (marker === 0xe1 && String.fromCharCode(...bytes.subarray(start, start + 6)) === 'Exif\0\0') {
      return tiffDate(bytes.subarray(start + 6, offset + 2 + length));
    }
    offset += 2 + length;
  }
  return undefined;
}

function tiffDate(tiff: Uint8Array): string | undefined {
  if (tiff.length < 8) return undefined;
  const little = tiff[0] === 0x49 && tiff[1] === 0x49;
  if (!little && !(tiff[0] === 0x4d && tiff[1] === 0x4d)) return undefined;
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const u16 = (at: number) => (at + 2 <= tiff.length ? view.getUint16(at, little) : -1);
  const u32 = (at: number) => (at + 4 <= tiff.length ? view.getUint32(at, little) : -1);
  const entries = (ifd: number) => {
    const count = u16(ifd);
    const found = new Map<number, number>();
    for (let i = 0; count > 0 && i < Math.min(count, 500); i += 1) {
      const at = ifd + 2 + i * 12;
      if (at + 12 > tiff.length) break;
      found.set(u16(at), at);
    }
    return found;
  };
  const text = (entry: number | undefined) => {
    if (entry === undefined) return undefined;
    const count = u32(entry + 4);
    const at = count <= 4 ? entry + 8 : u32(entry + 8);
    if (count < 10 || at < 0 || at + 10 > tiff.length) return undefined;
    const match = /^(\d{4}):(\d{2}):(\d{2})/.exec(String.fromCharCode(...tiff.subarray(at, at + 10)));
    if (!match || match[1] === '0000') return undefined;
    const day = `${match[1]}-${match[2]}-${match[3]}`;
    const month = Number(match[2]),
      date = Number(match[3]);
    return month >= 1 && month <= 12 && date >= 1 && date <= 31 ? day : undefined;
  };
  const ifd0 = entries(u32(4));
  const exifPointer = ifd0.get(0x8769);
  const exif = exifPointer === undefined ? new Map<number, number>() : entries(u32(exifPointer + 8));
  return text(exif.get(0x9003)) ?? text(exif.get(0x9004)) ?? text(ifd0.get(0x0132));
}

/** Size that fits a `side` square while keeping the aspect ratio; small images keep their size. */
export function fitSize(width: number, height: number, side = photoSide) {
  const scale = Math.min(1, side / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Links new photos to lesson records by the day they were taken. A day without a record gets a new
 * record dated that day and pointed at the next planned lesson that has none; the teacher fills in
 * what happened. Photos without a date stay unlinked.
 */
export function assignPhotos(lessons: readonly Lesson[], incoming: readonly Photo[], planned: readonly string[], makeId: () => string) {
  const next = [...lessons];
  let created = 0;
  const days = [...new Set(incoming.filter(photo => !photo.lessonId && validDay(photo.takenAt)).map(photo => photo.takenAt))].sort();
  for (const day of days) {
    if (next.some(lesson => lesson.date === day) || next.length >= lessonLimit) continue;
    const used = new Set(next.map(lesson => lesson.planned).filter(Boolean));
    next.push({
      id: makeId(),
      date: day,
      activity: '',
      observation: '',
      planned: planned.find(item => !used.has(item)) ?? '',
      status: 'done',
      note: '',
    });
    created += 1;
  }
  const photos = incoming.map(photo =>
    photo.lessonId || !validDay(photo.takenAt)
      ? photo
      : { ...photo, lessonId: next.find(lesson => lesson.date === photo.takenAt)?.id ?? '' },
  );
  return { lessons: next, photos, created };
}

export type Box = { x: number; y: number; w: number; h: number };

/** A box grown by `ratio` on every side and kept inside the image. */
export function growBox(box: Box, width: number, height: number, ratio = 0.25): Box {
  const x = Math.max(0, Math.floor(box.x - box.w * ratio));
  const y = Math.max(0, Math.floor(box.y - box.h * ratio));
  return {
    x,
    y,
    w: Math.min(width, Math.ceil(box.x + box.w * (1 + ratio))) - x,
    h: Math.min(height, Math.ceil(box.y + box.h * (1 + ratio))) - y,
  };
}

/** Share of the smaller box that the two boxes have in common. */
export function overlap(a: Box, b: Box) {
  const w = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const h = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return (w * h) / Math.max(1, Math.min(a.w * a.h, b.w * b.h));
}

/** Boxes found in overlapping tiles, with repeats of the same face dropped. */
export function mergeBoxes(boxes: readonly Box[]) {
  const kept: Box[] = [];
  for (const box of boxes) if (!kept.some(other => overlap(other, box) > 0.4)) kept.push(box);
  return kept;
}

/** Tiles of 1×1 up to 4×4 with a quarter of overlap, so small faces in a class photo are found too. */
export function detectionTiles(width: number, height: number): (Box & { grid: number })[] {
  const tiles: (Box & { grid: number })[] = [];
  for (const grid of [1, 2, 3, 4]) {
    const tw = width / grid,
      th = height / grid,
      pad = grid === 1 ? 0 : 0.25;
    for (let i = 0; i < grid; i += 1)
      for (let j = 0; j < grid; j += 1) {
        const x = Math.max(0, Math.floor((i - pad) * tw)),
          y = Math.max(0, Math.floor((j - pad) * th));
        tiles.push({
          x,
          y,
          w: Math.min(width, Math.ceil((i + 1 + pad) * tw)) - x,
          h: Math.min(height, Math.ceil((j + 1 + pad) * th)) - y,
          grid,
        });
      }
  }
  return tiles;
}

/**
 * Replaces an area of RGBA pixels with large single-colour blocks. The blocks are big enough that a
 * face cannot be recognised or restored, at least eight per side of the area.
 */
export function pixelate(data: Uint8ClampedArray, width: number, height: number, box: Box) {
  const x0 = Math.max(0, Math.floor(box.x)),
    y0 = Math.max(0, Math.floor(box.y));
  const x1 = Math.min(width, Math.ceil(box.x + box.w)),
    y1 = Math.min(height, Math.ceil(box.y + box.h));
  const cell = Math.max(6, Math.ceil(Math.max(x1 - x0, y1 - y0) / 8));
  for (let by = y0; by < y1; by += cell) {
    for (let bx = x0; bx < x1; bx += cell) {
      const ex = Math.min(x1, bx + cell),
        ey = Math.min(y1, by + cell);
      const sum = [0, 0, 0, 0];
      for (let y = by; y < ey; y += 1)
        for (let x = bx; x < ex; x += 1) {
          const at = (y * width + x) * 4;
          for (let c = 0; c < 4; c += 1) sum[c] += data[at + c];
        }
      const n = (ex - bx) * (ey - by);
      for (let y = by; y < ey; y += 1)
        for (let x = bx; x < ex; x += 1) {
          const at = (y * width + x) * 4;
          for (let c = 0; c < 4; c += 1) data[at + c] = Math.round(sum[c] / n);
        }
    }
  }
}

/** Photos a report may show: the teacher confirmed consent for the project and checked each photo. */
export function exportablePhotos(evidence: Pick<Evidence, 'photos' | 'photoConsent' | 'lessons'>) {
  if (!evidence.photoConsent) return [];
  const order = (photo: Photo) => {
    const index = evidence.lessons.findIndex(lesson => lesson.id === photo.lessonId);
    return index < 0 ? evidence.lessons.length : index;
  };
  return (evidence.photos ?? [])
    .filter(photo => photo.checked)
    .map((photo, index) => ({ photo, index }))
    .sort((a, b) => order(a.photo) - order(b.photo) || a.index - b.index)
    .slice(0, figureLimit)
    .map(item => item.photo);
}

const formatDay = (day: string) => day.replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, d) => `${y}. ${Number(m)}. ${Number(d)}.`);

/** “[그림 2] 2차시 근거 찾기(2026. 4. 3.) · 모둠별 증거 카드 비교” */
export function figureCaption(photo: Photo, number: number, lessons: readonly Lesson[]) {
  const lesson = lessons.find(item => item.id === photo.lessonId);
  const day = lesson?.date || photo.takenAt;
  const where = lesson ? `${lesson.planned || '계획 외 활동'}${validDay(day) ? `(${formatDay(day)})` : ''}` : '';
  const caption = photo.caption.replace(/\s+/g, ' ').trim();
  return `[그림 ${number}] ${[where, caption].filter(Boolean).join(' · ') || '수업 장면'}`;
}

/** Printed size of a photo in millimetres: at most 120 mm wide and 85 mm tall. */
export function figureSize(photo: Pick<Photo, 'width' | 'height'>) {
  const scale = Math.min(120 / photo.width, 85 / photo.height);
  return { width: Math.round(photo.width * scale * 10) / 10, height: Math.round(photo.height * scale * 10) / 10 };
}

/** Body lines a photo and its caption take, on the page model of 45 lines of about 5.3 mm. */
export const figureLines = (photo: Pick<Photo, 'width' | 'height'>) => figureSize(photo).height / 5.3 + 2;
