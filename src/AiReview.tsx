import { useEffect, useMemo, useRef, useState } from 'react';
import { checkAiSuggestions, type AiSource, type AiSuggestions } from './aiCheck';
import { sectionKey, type AiChoice } from './aiBundle';

const shorten = (text: string, max = 220) => (text.length > max ? `${text.slice(0, max)}…` : text);

/**
 * Claude's suggestions, item by item, each with what the app found when it checked it: numbers not in
 * the teacher's data, plan wording left in the report, identifying words, or text the teacher changed
 * after the folder was made. Nothing changes until the teacher applies the items they keep.
 */
export function AiReview({
  suggestions,
  source,
  photoLabel,
  onApply,
  onClose,
}: {
  suggestions: AiSuggestions;
  source: AiSource;
  photoLabel: (photoId: string) => string;
  onApply: (choice: AiChoice) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const result = useMemo(() => checkAiSuggestions(source, suggestions), [source, suggestions]);
  const errors = result.issues.filter(item => item.level === 'error');
  const general = result.issues.filter(item => item.where === 'requestId' || item.where === 'profileId');
  const blocked = errors.some(item => item.where === 'profileId');
  // Sections the teacher wrote themselves, or that changed since, are left for the teacher to tick.
  const [chosen, setChosen] = useState<Set<string>>(
    () =>
      new Set([
        ...result.sections
          .filter(
            item => !item.unchanged && !item.current.edited && !item.changedSince && !item.identity.some(found => found.level === 'high'),
          )
          .map(item => sectionKey(item.suggestion.kind, item.suggestion.id)),
        ...suggestions.captions.filter(item => source.photos.some(photo => photo.id === item.photoId)).map(item => `photo:${item.photoId}`),
      ]),
  );
  const [notes, setNotes] = useState(suggestions.notes.length > 0);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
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
    onApply({
      sections: new Set([...chosen].filter(key => !key.startsWith('photo:'))),
      captions: new Set([...chosen].filter(key => key.startsWith('photo:')).map(key => key.slice(6))),
      notes: notes && suggestions.notes.length > 0,
    });
    dialog.current?.close();
  };
  const validNotes = suggestions.notes.filter(note => source.documents[note.kind]?.some(item => item.id === note.sectionId));
  const count = [...chosen].length + (notes && validNotes.length ? 1 : 0);

  return (
    <dialog
      ref={dialog}
      className="plan-import ai-review"
      aria-labelledby="ai-review-title"
      onCancel={event => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id="ai-review-title">AI 제안 확인</h2>
      <p className="field-note">
        Claude가 만든 제안입니다. 반영할 항목만 고르세요. 반영한 절은 ‘AI 제안’으로 표시되고, 직접 읽은 뒤 ‘확인 완료’를 눌러야
        계획서·보고서를 내려받을 수 있습니다. 지금 초안은 버전 기록에 남습니다.
      </p>
      {general.map(item => (
        <p key={item.where} className="inline-note alert-note">
          {item.message}
        </p>
      ))}
      {!blocked && (
        <>
          {result.sections.length > 0 && (
            <fieldset className="plan-findings" id="ai-sections">
              <legend>문장 제안 {result.sections.length}건</legend>
              {result.sections.map(item => {
                const key = sectionKey(item.suggestion.kind, item.suggestion.id);
                const high = item.identity.some(found => found.level === 'high');
                return (
                  <div key={key} className="plan-finding ai-item">
                    <label>
                      <input
                        type="checkbox"
                        checked={chosen.has(key)}
                        disabled={item.unchanged || high}
                        onChange={e => toggle(key, e.target.checked)}
                      />
                      <strong>{item.where}</strong>
                    </label>
                    {item.suggestion.reason && <p className="ai-reason">{item.suggestion.reason}</p>}
                    <ul className="ai-flags">
                      {item.unchanged && <li>지금 문장과 같아 반영할 것이 없습니다.</li>}
                      {item.current.edited && <li className="warn">직접 고친 절입니다. 반영하면 고친 문장이 바뀝니다.</li>}
                      {item.changedSince && (
                        <li className="warn">AI 작업 폴더를 만든 뒤 이 절이 바뀌었습니다. 반영하면 그 뒤에 고친 내용이 사라집니다.</li>
                      )}
                      {item.unknownNumbers.length > 0 && (
                        <li className="warn">자료에 없는 숫자: {item.unknownNumbers.join(', ')} · 실행 기록이나 집계에서 확인하세요.</li>
                      )}
                      {item.planWording.length > 0 && <li className="warn">계획 표현: {item.planWording.join(', ')}</li>}
                      {item.identity.map(found => (
                        <li key={found.match} className="warn">
                          {found.level === 'high' ? '식별 정보라 반영할 수 없습니다' : '식별 정보일 수 있는 표현'}: ‘{found.match}’
                        </li>
                      ))}
                    </ul>
                    <details className="ai-compare">
                      <summary>지금 문장과 비교</summary>
                      <div className="recheck-compare">
                        <div>
                          <h5>지금 문장</h5>
                          {item.current.paragraphs.map((paragraph, i) => (
                            <p key={i}>{paragraph}</p>
                          ))}
                        </div>
                        <div>
                          <h5>AI 제안</h5>
                          {item.suggestion.paragraphs.map((paragraph, i) => (
                            <p key={i}>{paragraph}</p>
                          ))}
                        </div>
                      </div>
                    </details>
                  </div>
                );
              })}
            </fieldset>
          )}
          {suggestions.captions.length > 0 && (
            <fieldset className="plan-findings" id="ai-captions">
              <legend>사진 설명 {suggestions.captions.length}건</legend>
              {suggestions.captions.map(item => {
                const photo = source.photos.find(entry => entry.id === item.photoId);
                return (
                  <label key={item.photoId} className="plan-finding">
                    <input
                      type="checkbox"
                      checked={chosen.has(`photo:${item.photoId}`)}
                      disabled={!photo}
                      onChange={e => toggle(`photo:${item.photoId}`, e.target.checked)}
                    />
                    <span>
                      <strong>{photo ? photoLabel(item.photoId) : '찾을 수 없는 사진'}</strong>
                      <span className="plan-value">{item.caption}</span>
                      {photo?.caption && <small className="plan-replace">지금 설명을 바꿉니다: {shorten(photo.caption, 60)}</small>}
                    </span>
                  </label>
                );
              })}
            </fieldset>
          )}
          {suggestions.notes.length > 0 && (
            <fieldset className="plan-findings" id="ai-notes">
              <legend>검토 의견 {suggestions.notes.length}건</legend>
              <label className="plan-finding">
                <input type="checkbox" checked={notes} disabled={!validNotes.length} onChange={e => setNotes(e.target.checked)} />
                <span>
                  <strong>절마다 의견으로 추가</strong> <small>초안 편집의 동료 의견 자리에 ‘Claude(AI)’ 의견으로 붙습니다.</small>
                  <span className="plan-value">{shorten(validNotes.map(note => note.text).join(' / '))}</span>
                </span>
              </label>
            </fieldset>
          )}
        </>
      )}
      {errors.length > 0 && (
        <details className="ai-errors" open={blocked}>
          <summary>반영하지 못하는 항목 {errors.length}건</summary>
          <ul>
            {errors.map((item, i) => (
              <li key={i}>
                {item.where}: {item.message}
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="dialog-actions">
        <button type="button" className="button light" onClick={close}>
          닫기
        </button>
        <button type="button" className="button primary" id="ai-review-apply" disabled={blocked || !count} onClick={apply}>
          고른 항목 반영
        </button>
      </div>
    </dialog>
  );
}
