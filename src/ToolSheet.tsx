import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { lessonModel, toolLabels, toolTable, type ToolId } from './content';
import { researchTitle, type DataTable, type Project } from './research';

/** Rows of a class recording sheet: the class size when it is a number from 1 to 40, else 25. */
export function sheetRows(count = '') {
  const value = Number(count.trim());
  return Number.isInteger(value) && value >= 1 && value <= 40 ? value : 25;
}

/** The tool as the plan has it now (the teacher may have edited it), else the app's starting tool. */
export function sheetTable(project: Project, tool: ToolId): DataTable {
  const edited = project.draft?.plan.find(section => section.id === 'measure')?.table;
  return edited ?? toolTable(tool, lessonModel(project.inputs.subject, project.inputs.model), project.inputs.subject);
}

const shortLabel = (text: string) => (text.length > 18 ? `${text.slice(0, 17)}…` : text);
const marks: Partial<Record<ToolId, string>> = {
  rubric: '잘함 ○ · 보통 △ · 노력 필요 ×',
  artifact: '상 ○ · 중 △ · 하 ×',
};

/**
 * A printable sheet for using the assessment tool in class: a recording grid by anonymous number, or for
 * the survey a sheet each student fills in. Nothing on it names a student.
 */
export function ToolSheet({ project, tool, onClose }: { project: Project; tool: ToolId; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const table = sheetTable(project, tool);
  const title = table.title.replace(/\s*\(초안\)\s*$/, '');
  const rows = sheetRows(project.inputs.count);
  const items = table.rows.map(row => row[0]).filter(Boolean);
  const legend = marks[tool] ?? table.rows[0]?.[2] ?? '';
  useEffect(() => {
    const previousTitle = document.title;
    const opener = document.activeElement as HTMLElement | null;
    document.body.classList.add('has-preview');
    document.title = `${title} 기록지`;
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
  }, [onClose, title]);
  const head = (
    <div className="sheet-head">
      <h1>
        {title} {tool === 'survey' ? '응답지' : '기록지'}
      </h1>
      <p>
        {researchTitle(project.inputs) || '연구'} · 시점 □ 사전 □ 사후 □ ( )차시 · 날짜 &nbsp;&nbsp;&nbsp;&nbsp;년 &nbsp;&nbsp;월
        &nbsp;&nbsp;일
      </p>
    </div>
  );
  return createPortal(
    <div className="print-preview tool-sheet" role="dialog" aria-modal="true" aria-labelledby="tool-sheet-heading">
      <div className="print-toolbar">
        <div>
          <h2 id="tool-sheet-heading" tabIndex={-1} ref={heading}>
            검사 도구 기록지 · {toolLabels[tool]}
          </h2>
          <p>
            계획서 ‘검증 계획’의 표로 만든 {tool === 'survey' ? '학생 응답지' : `${rows}명 기록지`}입니다. 학생 이름 대신 번호로 기록하고,
            기록지는 학교 규정에 따라 보관해 주세요. 표를 고치려면 초안 편집에서 검증 계획의 표를 고칩니다.
          </p>
        </div>
        <div className="print-actions">
          <button type="button" className="button primary" onClick={() => window.print()}>
            인쇄
          </button>
          <button type="button" className="button light" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
      <article className="paper sheet-paper" aria-label="기록지">
        {head}
        {tool === 'survey' ? (
          <>
            <p className="sheet-meta">번호 ______ (이름은 쓰지 않습니다)</p>
            <p className="sheet-legend">① 전혀 아니다 ② 아니다 ③ 보통이다 ④ 그렇다 ⑤ 매우 그렇다</p>
            <table className="sheet-survey">
              <thead>
                <tr>
                  <th scope="col">문항</th>
                  {['①', '②', '③', '④', '⑤'].map(mark => (
                    <th key={mark} scope="col">
                      {mark}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item, index) => (
                  <tr key={index}>
                    <td>
                      {index + 1}. {item}
                    </td>
                    {[1, 2, 3, 4, 5].map(mark => (
                      <td key={mark} className="sheet-box">
                        □
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <>
            {(tool === 'rubric' || tool === 'artifact') && (
              <table className="sheet-criteria">
                <caption>판정 기준</caption>
                <thead>
                  <tr>
                    {table.headers.map(cell => (
                      <th key={cell} scope="col">
                        {cell}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row, index) => (
                    <tr key={index}>
                      {row.map((cell, j) => (
                        <td key={j}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {legend && <p className="sheet-legend">표시: {legend}</p>}
            <table className="sheet-grid">
              <thead>
                <tr>
                  <th scope="col">번호</th>
                  {items.map((item, index) => (
                    <th key={index} scope="col" title={item}>
                      {shortLabel(item)}
                    </th>
                  ))}
                  <th scope="col">비고</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: rows }, (_, index) => (
                  <tr key={index}>
                    <th scope="row">{index + 1}</th>
                    {items.map((_item, j) => (
                      <td key={j} />
                    ))}
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </article>
    </div>,
    document.body,
  );
}
