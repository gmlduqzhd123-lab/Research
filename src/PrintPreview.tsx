import { useEffect, useRef, useState } from 'react';
import { photoUrls } from './photoStore';
import { createPortal } from 'react-dom';
import { documentLabels, type ContestProfile } from './competition';
import { reportCharts, researchTitle, type Draft, type Kind } from './research';
import { documentOutline } from './documentOutline';
import type { ProfileId } from './competition';

/** On-screen A4 preview of one document. Printing it (or saving as PDF) uses the browser's print dialog. */
export function PrintPreview({
  profile,
  draft,
  kind,
  stale,
  onClose,
}: {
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
  // The same paragraphs in the same order as the HWPX file, including the summary and contents pages.
  const { blocks } = documentOutline(draft, kind, profile.id as ProfileId);
  const photoKey = blocks.flatMap(block => (block.type === 'image' ? [block.id] : [])).join('|');
  const charts = kind === 'report' ? reportCharts(draft.evidence, draft.inputs.count) : [];
  const chartKey = JSON.stringify(charts);
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (!photoKey) return;
    let made: Map<string, string> | null = null;
    let cancelled = false;
    const ids = photoKey.split('|');
    // Charts are drawn here; photos come from this browser's photo store.
    Promise.all([
      photoUrls(ids.filter(id => !id.startsWith('chart-'))),
      import('./charts')
        .then(({ chartImages }) => chartImages(JSON.parse(chartKey)))
        .then(images => new Map([...images].map(([id, blob]) => [id, URL.createObjectURL(blob)] as const))),
    ])
      .then(([photos, charts]) => new Map([...photos, ...charts]))
      .then(found => {
        if (cancelled) {
          found.forEach(url => URL.revokeObjectURL(url));
          return;
        }
        made = found;
        setUrls(found);
      })
      .catch(() => setUrls(new Map()));
    return () => {
      cancelled = true;
      made?.forEach(url => URL.revokeObjectURL(url));
    };
  }, [photoKey, chartKey]);

  useEffect(() => {
    const previousTitle = document.title;
    const opener = document.activeElement as HTMLElement | null;
    document.body.classList.add('has-preview');
    // The browser suggests the document title as the PDF file name.
    document.title = `${title} ${label}`;
    heading.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('has-preview');
      document.title = previousTitle;
      window.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [label, onClose, title]);

  return createPortal(
    <div className="print-preview" role="dialog" aria-modal="true" aria-labelledby="print-preview-heading">
      <div className="print-toolbar">
        <div>
          <h2 id="print-preview-heading" tabIndex={-1} ref={heading}>
            {label} 미리보기
          </h2>
          <p>
            인쇄 창에서 대상을 ‘PDF로 저장’으로 고르면 PDF 파일이 됩니다. 제출 양식의 글꼴·여백은 HWPX 파일을 한글에서 열어 맞춰 주세요.
          </p>
          {stale && (
            <p className="print-stale" role="status">
              {stale}
            </p>
          )}
        </div>
        <div className="print-actions">
          <button type="button" className="button primary" onClick={() => window.print()}>
            인쇄·PDF로 저장
          </button>
          <button type="button" className="button light" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
      <article className="paper" aria-label={`${label} 본문`}>
        {blocks.map((block, index) => {
          if (block.type === 'table')
            return (
              <table key={index}>
                <caption>{block.table.title}</caption>
                <thead>
                  <tr>
                    {block.table.headers.map(cell => (
                      <th key={cell} scope="col">
                        {cell}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.table.rows.map((row, i) => (
                    <tr key={i}>
                      {row.map((cell, j) => (
                        <td key={j}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          if (block.type === 'image')
            return (
              <figure key={index} className="paper-figure">
                {urls.get(block.id) ? (
                  <img src={urls.get(block.id)} alt="" style={{ width: `${block.width}mm`, maxWidth: '100%' }} />
                ) : (
                  <span className="paper-missing">{block.id.startsWith('chart-') ? '그래프를 그리는 중' : '사진 파일 없음'}</span>
                )}
                <figcaption>{block.caption}</figcaption>
              </figure>
            );
          if (!block.text.trim()) return null;
          const className = [`paper-${block.marker.slice(7).toLowerCase().replace('_', '-')}`, block.pageBreak ? 'page-break' : '']
            .filter(Boolean)
            .join(' ');
          const Tag =
            block.marker === 'STUDIO_TITLE' && index === 1
              ? 'h1'
              : block.marker === 'STUDIO_HEADING' || block.marker === 'STUDIO_TOC_HEADER'
                ? 'h2'
                : block.marker === 'STUDIO_SUBHEAD'
                  ? 'h3'
                  : 'p';
          return (
            <Tag key={index} className={className}>
              {block.text}
            </Tag>
          );
        })}
      </article>
    </div>,
    document.body,
  );
}
