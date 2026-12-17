import { Component, type ErrorInfo, type ReactNode } from 'react';
import { downloadFile } from './download';
import { photoFiles, photoIds } from './photoStore';
import { isBlankProject, listAllProjects, makeFullBackup } from './storage';

/**
 * Every saved project as one backup file, read straight from browser storage, so it works even when
 * the app itself cannot draw. Returns how many projects went into the file.
 */
export async function emergencyBackup() {
  const projects = (await listAllProjects()).map(item => item.project).filter(item => !isBlankProject(item));
  if (!projects.length) return 0;
  const now = new Date().toISOString();
  const files = await photoFiles(new Set(projects.flatMap(item => [...photoIds(item)]))).catch(() => ({}));
  downloadFile(
    new Blob([makeFullBackup(projects, now, files)], { type: 'application/json;charset=utf-8' }),
    `연구대회 작업실 긴급 백업 ${now.slice(0, 10)}.json`,
  );
  return projects.length;
}

/** A screen file that could not be loaded, usually because a new version replaced it. */
export const isChunkError = (error: Error) =>
  /dynamically imported module|Importing a module script failed|Failed to fetch|error loading dynamically|ChunkLoadError/i.test(
    `${error.name} ${error.message}`,
  );

type Props = { children: ReactNode; area: string; onReset?: () => void };
type State = { error: Error | null; status: string };

/**
 * Catches an error while drawing a screen and offers a way out instead of a blank page: a backup of
 * the saved work, another try and a reload.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, status: '' };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  backup = async () => {
    this.setState({ status: '백업 파일을 만드는 중…' });
    try {
      const count = await emergencyBackup();
      this.setState({
        status: count ? `저장된 프로젝트 ${count}개를 백업 파일로 내려받았습니다.` : '이 브라우저에 저장된 작업이 없습니다.',
      });
    } catch {
      this.setState({ status: '저장소를 읽지 못해 백업을 만들지 못했습니다. 새로 고침한 뒤 프로젝트 메뉴에서 백업해 주세요.' });
    }
  };

  retry = () => {
    this.setState({ error: null, status: '' });
    this.props.onReset?.();
  };

  render() {
    const { error, status } = this.state;
    if (!error) return this.props.children;
    const chunk = isChunkError(error);
    return (
      <section className="surface error-panel" role="alert" aria-labelledby="error-heading">
        <h2 id="error-heading">{this.props.area} 화면을 열지 못했습니다</h2>
        <p>
          {chunk
            ? '앱이 새 버전으로 바뀌어 이 화면 파일을 찾지 못했을 수 있습니다. 새로 고침하면 새 버전으로 열립니다.'
            : '화면을 그리는 중 문제가 생겼습니다. 작성한 내용은 이 브라우저에 저장되어 있으니, 먼저 백업을 내려받은 뒤 다시 시도하거나 새로 고침해 주세요.'}
        </p>
        <div className="review-actions">
          {chunk && (
            <button type="button" className="button primary" onClick={() => location.reload()}>
              새로 고침
            </button>
          )}
          <button type="button" className={chunk ? 'button light' : 'button primary'} id="error-backup" onClick={this.backup}>
            저장된 작업 백업 내려받기
          </button>
          <button type="button" className="button light" onClick={this.retry}>
            다시 시도
          </button>
          {!chunk && (
            <button type="button" className="text-button" onClick={() => location.reload()}>
              새로 고침
            </button>
          )}
        </div>
        <p role="status">{status}</p>
        <details className="error-detail">
          <summary>오류 내용(문의할 때 알려 주세요)</summary>
          <code>{error.message || error.name}</code>
        </details>
      </section>
    );
  }
}
