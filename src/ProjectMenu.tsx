import { useEffect } from 'react';
import { projectName, projectProgress, type Project } from './research';
import { projectLimit, type SavedProject } from './storage';
import { formatBackup } from './preferences';

/** The header menu for the open contest's projects: switch, create, rename, back up, restore and delete. */
export function ProjectMenu({
  stats,
  open,
  disabled,
  title,
  lastBackup,
  persisted,
  project,
  projects,
  slot,
  onToggle,
  onClose,
  onRename,
  onSwitch,
  onCreate,
  onDuplicate,
  onBackup,
  onAllBackup,
  onLockedBackup,
  onImport,
  onDelete,
  onQuick,
}: {
  stats: string;
  open: boolean;
  disabled: boolean;
  title: string;
  lastBackup: string | null;
  persisted: boolean | null;
  project: Project;
  projects: readonly SavedProject[];
  slot: string;
  onToggle: () => void;
  onClose: () => void;
  onRename: (name: string) => void;
  onSwitch: (slot: string) => void;
  onCreate: () => void;
  onDuplicate: () => void;
  onBackup: () => void;
  onAllBackup: () => void;
  onLockedBackup: () => void;
  onImport: () => void;
  onDelete: () => void;
  onQuick: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent | MouseEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !(event.target as Element).closest('.menu-container')) onClose();
    };
    document.addEventListener('keydown', close);
    document.addEventListener('mousedown', close);
    return () => {
      document.removeEventListener('keydown', close);
      document.removeEventListener('mousedown', close);
    };
  }, [open, onClose]);

  return (
    <div className="menu-container">
      <button
        className="button light project-menu-button"
        disabled={disabled}
        type="button"
        aria-expanded={open}
        aria-controls="project-menu"
        onClick={onToggle}
      >
        프로젝트 <span aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div className="project-menu" id="project-menu">
          <p className="menu-meta">
            {title}
            <br />
            마지막 백업: {formatBackup(lastBackup)}
            <br />
            저장 공간: {persisted ? '브라우저가 유지함' : '브라우저가 정리할 수 있음'}
            {stats && (
              <>
                <br />
                <span title="이 기록은 이 브라우저와 백업 파일에만 남고 어디에도 보내지 않습니다.">작성 기록: {stats}</span>
              </>
            )}
          </p>
          <label className="menu-name">
            프로젝트 이름
            <input
              value={project.name}
              maxLength={80}
              placeholder={projectName({ ...project, name: '' })}
              onChange={event => onRename(event.target.value)}
            />
          </label>
          <div className="menu-projects" role="group" aria-label={`${title} 프로젝트`}>
            {projects.map(item => (
              <button type="button" key={item.slot} aria-current={item.slot === slot || undefined} onClick={() => onSwitch(item.slot)}>
                <span>
                  {projectName(item.project)}
                  {item.slot === slot && <span className="sr-only"> (지금 연 프로젝트)</span>}
                </span>
                <small>
                  {projectProgress(item.project) || '작성 전'}
                  {item.savedAt ? ` · ${formatBackup(item.savedAt)} 저장` : ''}
                </small>
              </button>
            ))}
          </div>
          <button type="button" disabled={projects.length >= projectLimit} onClick={onCreate}>
            + 새 프로젝트
          </button>
          <button type="button" disabled={projects.length >= projectLimit} onClick={onDuplicate}>
            지금 프로젝트 복제
          </button>
          <button
            type="button"
            id="open-quick-record"
            onClick={() => {
              onQuick();
              onClose();
            }}
          >
            빠른 수업 기록
          </button>
          <hr />
          <button
            type="button"
            onClick={() => {
              onBackup();
              onClose();
            }}
          >
            백업 다운로드
          </button>
          <button type="button" onClick={onAllBackup}>
            모든 대회 한 파일로 백업
          </button>
          <button type="button" onClick={onLockedBackup}>
            비밀번호로 잠근 전체 백업
          </button>
          <button type="button" onClick={onImport}>
            백업 불러오기
          </button>
          <button type="button" className="danger-text" onClick={onDelete}>
            프로젝트 삭제
          </button>
        </div>
      )}
    </div>
  );
}
