import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getProfile } from './competition';
import { DocumentTable } from './DraftEditor';
import { commentLimit, makeReviewReply, type ReviewRequest } from './review';
import type { Kind } from './research';

/**
 * A colleague's view of a review request: the document text read-only and a comment box per section.
 * The comments live only on this screen until the comment file is downloaded.
 */
export function ReviewMode({
  request,
  onDownload,
  onClose,
}: {
  request: ReviewRequest;
  onDownload: (file: Blob, name: string) => void;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [reviewer, setReviewer] = useState('');
  const [comments, setComments] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const written = Object.values(comments).filter(value => value.trim()).length;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    document.body.classList.add('has-preview');
    heading.current?.focus();
    return () => {
      document.body.classList.remove('has-preview');
      opener?.focus();
    };
  }, []);

  useEffect(() => {
    if (!written || saved) return;
    // Leaving the page would lose comments that were never downloaded.
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [written, saved]);

  function download() {
    const list = Object.entries(comments).map(([key, text]) => {
      const [kind, sectionId] = key.split(':') as [Kind, string];
      return { kind, sectionId, text };
    });
    const reply = makeReviewReply(request, reviewer, list);
    onDownload(
      new Blob([JSON.stringify(reply, null, 2)], { type: 'application/json;charset=utf-8' }),
      `${request.title} 검토 의견${reviewer.trim() ? ` ${reviewer.trim()}` : ''}.json`.replace(/[\\/:*?"<>|]/g, ' '),
    );
    setSaved(true);
  }

  function close() {
    if (written && !saved && !window.confirm('내려받지 않은 의견은 사라집니다. 닫을까요?')) return;
    onClose();
  }

  return createPortal(
    <div className="print-preview review-mode" role="dialog" aria-modal="true" aria-labelledby="review-heading">
      <div className="print-toolbar">
        <div>
          <h2 id="review-heading" tabIndex={-1} ref={heading}>
            동료 검토 · {getProfile(request.profileId).title}
          </h2>
          <p>
            {request.title}. 절마다 의견을 적고 ‘의견 파일 내려받기’로 저장해 작성자에게 보내 주세요. 이 화면의 의견은 브라우저에 저장되지
            않습니다.
          </p>
          <label className="review-name">
            검토자 표시(선택)
            <input
              value={reviewer}
              maxLength={40}
              placeholder="예: 3학년 부장"
              onChange={event => {
                setReviewer(event.target.value);
                setSaved(false);
              }}
            />
          </label>
        </div>
        <div className="print-actions">
          <button type="button" className="button primary" disabled={!written} onClick={download}>
            의견 파일 내려받기{written ? ` (${written})` : ''}
          </button>
          <button type="button" className="button light" onClick={close}>
            닫기
          </button>
        </div>
      </div>
      {saved && (
        <p className="review-saved" role="status">
          의견 파일을 내려받았습니다. 작성자는 프로젝트 메뉴의 ‘백업 불러오기’로 이 파일을 열면 됩니다.
        </p>
      )}
      {(['plan', 'report'] as const).map(kind => (
        <article key={kind} className="paper review-paper" aria-label={`${request.labels[kind]} 검토`}>
          <p className="paper-kind">{request.labels[kind]}</p>
          {request.documents[kind].map((section, index) => {
            const key = `${kind}:${section.id}`;
            return (
              <section key={key} className="review-section" aria-labelledby={`review-${key}`}>
                <h3 className="paper-heading" id={`review-${key}`}>
                  {index + 1}. {section.title}
                </h3>
                {section.paragraphs.map((paragraph, i) => (
                  <p key={i} className="paper-body">
                    {paragraph}
                  </p>
                ))}
                {section.table && <DocumentTable table={section.table} />}
                <label className="review-comment">
                  이 절에 대한 의견
                  <textarea
                    id={`comment-${kind}-${section.id}`}
                    rows={3}
                    maxLength={commentLimit}
                    value={comments[key] ?? ''}
                    onChange={event => {
                      setComments(current => ({ ...current, [key]: event.target.value }));
                      setSaved(false);
                    }}
                  />
                </label>
              </section>
            );
          })}
        </article>
      ))}
    </div>,
    document.body,
  );
}
