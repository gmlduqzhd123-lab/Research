import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { documentLabels, type ContestProfile } from './competition';
import { researchTitle, type Draft, type Kind } from './research';

/** On-screen A4 preview of one document. Printing it (or saving as PDF) uses the browser's print dialog. */
export function PrintPreview({ profile, draft, kind, stale, onClose }: {
  profile: ContestProfile;
  draft: Draft;
  kind: Kind;
  /** Set when the draft has not yet taken in the latest inputs or records. */
  stale: string;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const label = documentLabels(profile)[kind];
  const title = researchTitle(draft.inputs);
  const meta = `${profile.edition} / 초등 ${draft.inputs.grade}학년 / ${draft.inputs.subject.trim()} / ${draft.inputs.count ? `${draft.inputs.count}명` : '인원 미정'}`;

  useEffect(() => {
    const previousTitle = document.title;
    const opener = document.activeElement as HTMLElement | null;
    document.body.classList.add('has-preview');
    // The browser suggests the document title as the PDF file name.
    document.title = `${title} ${label}`;
    heading.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('has-preview');
      document.title = previousTitle;
      window.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [label, onClose, title]);

  return createPortal(<div className="print-preview" role="dialog" aria-modal="true" aria-labelledby="print-preview-heading">
    <div className="print-toolbar">
      <div>
        <h2 id="print-preview-heading" tabIndex={-1} ref={heading}>{label} 미리보기</h2>
        <p>인쇄 창에서 대상을 ‘PDF로 저장’으로 고르면 PDF 파일이 됩니다. 제출 양식의 글꼴·여백은 HWPX 파일을 한글에서 열어 맞춰 주세요.</p>
        {stale && <p className="print-stale" role="status">{stale}</p>}
      </div>
      <div className="print-actions">
        <button type="button" className="button primary" onClick={() => window.print()}>인쇄·PDF로 저장</button>
        <button type="button" className="button light" onClick={onClose}>닫기</button>
      </div>
    </div>
    <article className="paper" aria-label={`${label} 본문`}>
      <header className="paper-header">
        <p className="paper-kind">{profile.title} {label}</p>
        <h1>{title}</h1>
        <p className="paper-meta">{meta}</p>
        <p className="paper-notice">{profile.submissionStatus}</p>
      </header>
      {draft[kind].map((section, index) => <section key={section.id} className="paper-section">
        <h2>{index + 1}. {section.title}</h2>
        {section.paragraphs.filter(text => text.trim()).map((text, i) => <p key={i}>{text}</p>)}
        {section.table && <table>
          <caption>{section.table.title}</caption>
          <thead><tr>{section.table.headers.map(cell => <th key={cell} scope="col">{cell}</th>)}</tr></thead>
          <tbody>{section.table.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
        </table>}
      </section>)}
    </article>
  </div>, document.body);
}
