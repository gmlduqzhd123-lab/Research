/**
 * How much of a section the teacher has rewritten from the app's automatic text. Judges read many
 * reports, and text left as the app made it reads the same in every one, so the editor and the export
 * check show the share of sentences that differ from the automatic ones.
 */
import type { Draft, Kind, Section } from './model';

/** Below this share a section still reads as the app's text. */
export const rewriteGoal = 0.3;
/** Sentences this close to an automatic one, by shared letter pairs, count as left as they were. */
const sameThreshold = 0.85;
/** Sections shorter than this are headings or blanks, not worth a check. */
const minChars = 80;

export function sentences(text: string) {
  return text
    .split(/(?<=[.?!。])\s+|\n+/)
    .map(item => item.trim())
    .filter(item => item.replace(/[\s\p{P}]/gu, '').length >= 4);
}

const letters = (text: string) => text.replace(/[\s\p{P}\p{S}]/gu, '');

function pairs(text: string) {
  const counts = new Map<string, number>();
  for (let index = 0; index < text.length - 1; index += 1) {
    const pair = text.slice(index, index + 2);
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  return counts;
}

/** Dice similarity of letter pairs: 1 for the same letters in the same order, near 0 for different text. */
export function similarity(a: string, b: string) {
  const left = letters(a);
  const right = letters(b);
  if (left === right) return 1;
  if (left.length < 2 || right.length < 2) return 0;
  const one = pairs(left);
  const other = pairs(right);
  let shared = 0;
  for (const [pair, count] of one) shared += Math.min(count, other.get(pair) ?? 0);
  return (2 * shared) / (left.length - 1 + right.length - 1);
}

export type Rewrite = { chars: number; rewritten: number; share: number };

/** The share of a section's letters in sentences that are not (nearly) the automatic text's. */
export function rewriteShare(paragraphs: readonly string[], automatic: readonly string[]): Rewrite {
  const own = paragraphs.flatMap(sentences);
  const auto = automatic.flatMap(sentences);
  const autoSet = new Set(auto.map(letters));
  let chars = 0;
  let rewritten = 0;
  for (const sentence of own) {
    const size = letters(sentence).length;
    chars += size;
    const kept = autoSet.has(letters(sentence)) || auto.some(item => similarity(item, sentence) >= sameThreshold);
    if (!kept) rewritten += size;
  }
  return { chars, rewritten, share: chars ? rewritten / chars : 0 };
}

export type SectionRewrite = Rewrite & { kind: Kind; id: string; title: string };

/** Every section long enough to judge, with how much of it differs from the automatic draft. */
export function draftRewrites(draft: Draft, automatic: Draft): SectionRewrite[] {
  return (['plan', 'report'] as const).flatMap(kind =>
    draft[kind]
      .map((section: Section) => {
        const auto = automatic[kind].find(item => item.id === section.id);
        return { kind, id: section.id, title: section.title, ...rewriteShare(section.paragraphs, auto?.paragraphs ?? []) };
      })
      .filter(item => item.chars >= minChars),
  );
}

export const percent = (share: number) => `${Math.round(share * 100)}%`;
