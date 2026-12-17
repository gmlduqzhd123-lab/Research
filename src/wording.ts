/** Text helpers with no dependencies, shared by the app and the AI check tool. */

/** A short fingerprint of a section's automatic content: its paragraphs and table. */
export function sectionBasis(section: { paragraphs: readonly string[]; table?: { title: string; rows: readonly (readonly string[])[] } }) {
  const text = JSON.stringify([section.paragraphs, section.table?.rows ?? null, section.table?.title ?? null]);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return `${hash.toString(16).padStart(8, '0')}-${text.length}`;
}

// Syllables ending in ㄹ, as in 할·될·살필·높일 before “것이다”.
const rieul = Array.from({ length: 399 }, (_, i) => String.fromCharCode(0xac00 + i * 28 + 8)).join('');
/** Wording that reads like a plan: “예정이다”, “~할 것이다”, “하고자 한다”, “기대된다” and the like. */
export const planPhrases = new RegExp(
  `[가-힣]*(?:예정이다|예정임|예정\\.|할 계획이다|[${rieul}] 것이다|하겠다|하고자 한다|기대된다|예상된다|것으로 예상한다)`,
  'g',
);
