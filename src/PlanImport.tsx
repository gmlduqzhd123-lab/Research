import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { futurePhrases, readPlan, textLines, type PlanField, type PlanReading } from './planImport';
import { researchFieldLabels, type Reference, type Research } from './research';

const shorten = (text: string, max = 160) => (text.length > max ? `${text.slice(0, max)}…` : text);
const display = (key: PlanField, value: string) => (key === 'grade' ? `초등 ${value}학년` : key === 'count' ? `${value}명` : value);

/**
 * Reads a plan the teacher already wrote (HWPX, DOCX or pasted text) and offers what it found field
 * by field, each with where it came from. Nothing changes until the teacher applies the chosen fields.
 */
export function PlanImport({
  values,
  onApply,
  onClose,
}: {
  values: Research;
  onApply: (patch: Partial<Research>, references: Omit<Reference, 'id'>[]) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [pasted, setPasted] = useState('');
  const [reading, setReading] = useState<PlanReading | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState('');
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const show = (result: PlanReading, from: string) => {
    setReading(result);
    // Empty fields are filled by default; a field the teacher already wrote is replaced only on request.
    setChosen(
      new Set([
        ...result.findings.filter(item => !(values[item.key] ?? '').trim()).map(item => item.key),
        ...(result.references ? ['references'] : []),
      ]),
    );
    const found = result.findings.length + (result.references ? 1 : 0);
    setStatus(
      found
        ? `${from}에서 ${found}개 항목을 찾았습니다. 넣을 항목을 확인해 주세요.`
        : `${from}에서 찾은 항목이 없습니다. ‘1. 연구의 필요성’처럼 번호가 붙은 제목이 있는지 확인하거나 본문을 붙여넣어 주세요.`,
    );
  };
  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    try {
      if (picked.size > 30_000_000) throw new Error('30MB 이하의 계획서 파일을 골라 주세요.');
      setStatus('계획서를 읽는 중입니다…');
      // The zip reader loads only when a file is chosen.
      const { readPlanFile } = await import('./planFile');
      show(readPlan(await readPlanFile(picked.name, await picked.arrayBuffer())), `‘${picked.name}’`);
    } catch (error) {
      setReading(null);
      setStatus(error instanceof Error ? error.message : '계획서를 읽지 못했습니다.');
    }
  }
  const toggle = (key: string, on: boolean) =>
    setChosen(current => {
      const next = new Set(current);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  const close = () => {
    dialog.current?.close();
    onClose();
  };
  const apply = () => {
    if (!reading) return;
    const findings = reading.findings.filter(item => chosen.has(item.key));
    onApply(
      Object.fromEntries(findings.map(item => [item.key, item.value])),
      chosen.has('references') ? (reading.references?.items ?? []) : [],
    );
    dialog.current?.close();
  };
  const future = reading
    ? reading.findings.filter(item => chosen.has(item.key)).reduce((sum, item) => sum + futurePhrases(item.value).length, 0)
    : 0;

  return (
    <dialog
      ref={dialog}
      className="plan-import"
      aria-labelledby="plan-import-title"
      onCancel={event => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id="plan-import-title">작성한 계획서 불러오기</h2>
      <p className="field-note">
        HWPX·DOCX 파일을 고르거나 계획서 글을 붙여넣으면, 앱의 입력 칸에 맞는 내용을 찾아 보여 줍니다. 파일은 이 브라우저 안에서만 읽고
        어디에도 보내지 않습니다. HWP·PDF는 한글에서 HWPX로 저장하거나 본문을 복사해 붙여넣어 주세요.
      </p>
      <div className="plan-import-source">
        <button type="button" className="button light" id="plan-file-button" onClick={() => file.current?.click()}>
          파일 고르기 (HWPX·DOCX)
        </button>
        <input ref={file} type="file" hidden accept=".hwpx,.docx,.hwp,.pdf,.txt" aria-label="계획서 파일" onChange={choose} />
        <label htmlFor="plan-paste">또는 계획서 글 붙여넣기</label>
        <textarea
          id="plan-paste"
          rows={4}
          value={pasted}
          maxLength={60000}
          onChange={e => setPasted(e.target.value)}
          placeholder={'Ⅰ. 연구의 필요성\n…\nⅡ. 연구의 목적\n…'}
        />
        <button
          type="button"
          className="button light"
          id="plan-paste-read"
          disabled={!pasted.trim()}
          onClick={() => show(readPlan(textLines(pasted)), '붙여넣은 글')}
        >
          붙여넣은 글 읽기
        </button>
      </div>
      <p className="inline-note" role="status" id="plan-import-status">
        {status}
      </p>
      {reading && (reading.findings.length > 0 || reading.references) && (
        <fieldset className="plan-findings">
          <legend>넣을 항목</legend>
          {reading.findings.map(item => {
            const now = (values[item.key] ?? '').trim();
            return (
              <label key={item.key} className="plan-finding">
                <input type="checkbox" checked={chosen.has(item.key)} onChange={e => toggle(item.key, e.target.checked)} />
                <span>
                  <strong>{researchFieldLabels[item.key]}</strong> <small>{item.source}</small>
                  <span className="plan-value">{shorten(display(item.key, item.value))}</span>
                  {now && now !== item.value && <small className="plan-replace">지금 입력한 내용을 바꿉니다: {shorten(now, 60)}</small>}
                </span>
              </label>
            );
          })}
          {reading.references && (
            <label className="plan-finding">
              <input type="checkbox" checked={chosen.has('references')} onChange={e => toggle('references', e.target.checked)} />
              <span>
                <strong>참고문헌 {reading.references.items.length}건</strong>{' '}
                <small>{reading.references.source} · 실행·근거의 참고문헌에 추가</small>
                <span className="plan-value">
                  {shorten(
                    reading.references.items
                      .map(item => [item.author && `${item.author}(${item.year})`, item.title].filter(Boolean).join(' '))
                      .join(' / '),
                  )}
                </span>
              </span>
            </label>
          )}
        </fieldset>
      )}
      {future > 0 && (
        <p className="inline-note alert-note" id="plan-future">
          고른 글에 ‘~할 것이다’ 같은 계획 표현이 {future}곳 있습니다. 그대로 두고 보고서로 옮기면 점검·출력 단계에서 고칠 곳으로
          표시합니다.
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" className="button light" onClick={close}>
          닫기
        </button>
        <button type="button" className="button primary" id="plan-import-apply" disabled={!reading || !chosen.size} onClick={apply}>
          고른 항목 넣기
        </button>
      </div>
    </dialog>
  );
}
