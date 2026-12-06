import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { ContestSummary, DraftEditor, EvidenceForm, ExportPanel, ResearchForm } from './components';
import { downloadFile, makeHwpx } from './hwpx';
import { carryEdits, changedFields, contestExamples, evidenceIds, exampleResearch, exportBlocker, localDraftProvider, newProject, updateReport, validateResearch, type Evidence, type Kind, type Project, type Research } from './research';
import { documentLabels, getProfile, isProfileId, profile as defaultProfile, profiles, type ProfileId } from './competition';
import { loadProject, parseBackup, saveProject, StorageConflict } from './storage';
import './styles.css';

const steps = [
  { id: 'setup', label: '연구 정보', title: '연구 기본 정보' },
  { id: 'draft', label: '초안 편집', title: '계획서와 보고서 초안' },
  { id: 'evidence', label: '실행·근거', title: '실행과 검증 자료 기록' },
  { id: 'export', label: '점검·출력', title: '작성 상태 확인 및 한글 출력' },
] as const;
type Step = typeof steps[number]['id'];

const profilePreference = 'research-studio-active-profile';

function App() {
  const [profileId, setProfile] = useState<ProfileId>(() => {
    try {
      const saved = localStorage.getItem(profilePreference);
      if (isProfileId(saved)) return saved;
    } catch { /* The editor can start with the default if local preferences are unavailable. */ }
    return defaultProfile.id;
  });
  return <ProjectApp key={profileId} profileId={profileId} onProfile={next => {
    try { localStorage.setItem(profilePreference, next); } catch { /* Keep the selection for this visit. */ }
    setProfile(next);
  }} />;
}

function ProjectApp({ profileId, onProfile }: { profileId: ProfileId; onProfile: (id: ProfileId) => void }) {
  const [initial] = useState(() => newProject(profileId));
  const [project, setProject] = useState<Project>(initial);
  const profile = getProfile(profileId);
  const labels = documentLabels(profile);
  const [step, setStep] = useState<Step>('setup');
  const [kind, setKind] = useState<Kind>('plan');
  const [sectionId, setSectionId] = useState('');
  const [ready, setReady] = useState(false);
  const [saveLabel, setSaveLabel] = useState('저장 확인 중');
  const [saveIssue, setSaveIssue] = useState('');
  const [notice, setNotice] = useState('');
  const [evidenceConfirmation, setEvidenceConfirmation] = useState('');
  const [focusTarget, setFocusTarget] = useState('');
  const [errors, setErrors] = useState<Partial<Record<keyof Research, string>>>({});
  const [busy, setBusy] = useState<Kind | null>(null);
  const [projectMenu, setProjectMenu] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const inputFile = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  const loaded = useRef<Project>(initial);
  const latestQueued = useRef<Project>(initial);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const storageBlocked = useRef(false);

  useEffect(() => {
    let active = true;
    loadProject(profileId).then(snapshot => {
      if (!active) return;
      if (snapshot) {
        revision.current = snapshot.revision;
        loaded.current = snapshot.project;
        setProject(snapshot.project);
        if (snapshot.project.draft) setStep('draft');
      }
      setSaveLabel(snapshot ? '저장됨' : '이 브라우저에 저장');
    }).catch(() => {
      if (!active) return;
      storageBlocked.current = true;
      setSaveLabel('백업 필요');
      setSaveIssue('브라우저 저장소를 열 수 없습니다. 작성한 내용은 프로젝트 백업으로 보관하세요.');
    }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [profileId]);

  useEffect(() => {
    if (!ready || project === loaded.current || storageBlocked.current) return;
    latestQueued.current = project;
    setSaveLabel('저장 중…');
    queue.current = queue.current.then(async () => {
      if (storageBlocked.current) return;
      try {
        revision.current = await saveProject(project, revision.current);
        loaded.current = project;
        if (latestQueued.current === project) setSaveLabel('저장됨');
        setSaveIssue('');
      } catch (error) {
        // Keep the editable copy available for backup after a conflict or quota error.
        storageBlocked.current = true;
        setSaveLabel('백업 필요');
        setSaveIssue(error instanceof StorageConflict
          ? '다른 탭에서 저장했습니다. 이 탭의 작업은 프로젝트 백업으로 보관할 수 있습니다.'
          : '브라우저 저장에 실패했습니다. 새로고침 전에 프로젝트 백업을 내려받으세요.');
      }
    });
  }, [project, ready]);

  useEffect(() => {
    if (!focusTarget) return;
    const target = document.getElementById(focusTarget);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
    setFocusTarget('');
  }, [focusTarget]);

  const active = steps.find(item => item.id === step)!;
  const changes = changedFields(project.draft, project.inputs, project.evidence);
  const hasDraft = project.draft !== null;
  const canOpen = (next: Step) => ready && (next === 'setup' || next === 'evidence' || hasDraft);

  function navigate(next: Step, target?: string) {
    setNotice('');
    setStep(next);
    if (target) setFocusTarget(target);
    else window.scrollTo(0, 0);
  }

  function openSection(documentKind: Kind, id: string) {
    setKind(documentKind);
    setSectionId(id);
    navigate('draft', 'editor-section');
  }

  function openEvidence(target: 'practice' | 'method' | 'apply') {
    if (target === 'apply') {
      navigate('evidence', 'apply-evidence');
      return;
    }
    if (target === 'method') {
      navigate('evidence', 'metric-heading');
      return;
    }
    const fields = ['date', 'activity', 'observation'] as const;
    const focused = project.evidence.lessons.find(lesson => fields.some(field => !lesson[field].trim()));
    const field = focused && fields.find(key => !focused[key].trim());
    navigate('evidence', focused ? `lesson-${project.evidence.lessons.indexOf(focused)}-${field}` : 'add-lesson');
  }

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const newErrors = validateResearch(project.inputs);
    setErrors(newErrors);
    if (Object.keys(newErrors).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      setNotice('필수 입력을 확인해 주세요.');
      return;
    }
    const generated = localDraftProvider.generate(project.inputs, project.evidence, profileId);
    if (project.draft) {
      generated.plan = carryEdits(generated.plan, project.draft.plan);
      generated.report = carryEdits(generated.report, project.draft.report);
    }
    setProject(current => ({ ...current, draft: generated }));
    setEvidenceConfirmation('');
    setKind('plan');
    setSectionId('');
    navigate('draft');
    setNotice(`${labels.plan}·${labels.report} 초안을 만들었습니다.`);
  }

  function setInput(key: keyof Research, value: string) {
    setProject(current => ({ ...current, inputs: { ...current.inputs, [key]: value } }));
    setErrors(current => ({ ...current, [key]: undefined }));
  }

  function editSection(section: string, text: string) {
    const lines = text.split(/\n{2,}/);
    const paragraphs = lines.length > 50 ? [...lines.slice(0, 49), lines.slice(49).join('\n\n')] : lines;
    setProject(current => current.draft ? {
      ...current,
      draft: { ...current.draft, [kind]: current.draft[kind].map(item => item.id === section ? { ...item, paragraphs, edited: true } : item) },
    } : current);
  }

  function restoreSection(section: string) {
    if (!project.draft || !window.confirm('이 절을 자동 문안으로 되돌릴까요?')) return;
    const generated = localDraftProvider.generate(project.draft.inputs, project.draft.evidence, profileId);
    setProject(current => current.draft ? {
      ...current, draft: { ...current.draft, [kind]: current.draft[kind].map(item => item.id === section ? generated[kind].find(item => item.id === section)! : item) },
    } : current);
    setNotice('선택한 절을 자동 문안으로 되돌렸습니다.');
  }

  function applyEvidence() {
    if (!project.draft) return;
    if (changes.inputs) { setNotice('기본 정보의 변경 내용을 반영하려면 연구 정보에서 초안을 갱신해 주세요.'); return; }
    const edited = project.draft.report.some(section => section.edited && evidenceIds.has(section.id));
    setProject(current => current.draft ? { ...current, draft: updateReport(current.draft, current.evidence, profileId) } : current);
    setEvidenceConfirmation(edited ? '보고서 표를 갱신했습니다. 직접 편집한 본문은 유지했습니다.' : '보고서의 실천 과정과 결과에 기록을 반영했습니다.');
    setFocusTarget('evidence-confirmation');
  }

  async function download(kind: Kind) {
    if (!project.draft || exportBlocker(kind, changes) || busy) return;
    setBusy(kind);
    try {
      downloadFile(await makeHwpx(project.draft, kind, profileId), `${profile.title} ${labels[kind]}.hwpx`);
      setNotice(`${labels[kind]} HWPX를 내려받았습니다.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '한글 파일 생성에 실패했습니다.');
    } finally { setBusy(null); }
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (file.size > 2_000_000) throw new Error('2MB 이하의 연구 프로젝트 백업을 선택해 주세요.');
      const restored = parseBackup(await file.text());
      if (restored.profileId !== profileId) throw new Error(`대회 선택에서 ${getProfile(restored.profileId).title}을 선택한 뒤 백업을 불러오세요.`);
      if (project !== initial && !window.confirm('이 대회의 현재 작업을 백업 파일로 바꿀까요?')) return;
      setProject(restored);
      setEvidenceConfirmation('');
      setProjectMenu(false);
      setErrors({});
      navigate(restored.draft ? 'draft' : 'setup');
      setKind('plan');
      setSectionId('');
      setNotice('연구 프로젝트를 불러왔습니다.');
    } catch (error) {
      setNotice(error instanceof SyntaxError ? '백업 파일의 JSON 형식을 읽을 수 없습니다.' : error instanceof Error ? error.message : '백업을 읽을 수 없습니다.');
    }
  }

  return <>
    <header className="top-bar">
      <div className="top-inner">
        <button className="brand" onClick={() => navigate('setup')} aria-label="연구대회 작업실 홈"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span><span>연구대회 작업실<small>초등 교원용</small></span></button>
        <div className="top-actions"><span className="save-state" role="status"><span className={saveIssue ? 'save-dot attention' : 'save-dot'} />{saveLabel}</span>
          <button className="button light ys-top" type="button" data-ys-install>📲 <span className="ys-wide">앱 </span>설치</button>
          <button className="button light ys-top" type="button" data-qr aria-label="QR 코드로 접속">📱 QR</button>
          <div className="menu-container"><button className="button light project-menu-button" disabled={!ready} type="button" aria-expanded={projectMenu} onClick={() => { setProjectMenu(value => !value); setConfirmReset(false); }}>프로젝트 <span aria-hidden="true">⌄</span></button>
            {projectMenu && <div className="project-menu">
              <button type="button" onClick={() => { downloadFile(new Blob([JSON.stringify(project, null, 2)], { type: 'application/json;charset=utf-8' }), '연구 프로젝트 백업.json'); setProjectMenu(false); }}>백업 다운로드</button>
              <button type="button" onClick={() => inputFile.current?.click()}>백업 불러오기</button>
              <button type="button" className="danger-text" onClick={() => setConfirmReset(value => !value)}>프로젝트 삭제</button>
              {confirmReset && <div className="confirm-box"><p>이 대회에 저장된 프로젝트를 지울까요?</p><button type="button" onClick={() => { setProject(newProject(profileId)); setEvidenceConfirmation(''); setConfirmReset(false); setProjectMenu(false); setErrors({}); navigate('setup'); setNotice('프로젝트를 초기화했습니다.'); }}>삭제 확인</button></div>}
            </div>}
          </div>
          <input type="file" accept="application/json,.json" ref={inputFile} hidden onChange={importBackup} />
        </div>
      </div>
    </header>
    <main className="workspace">
      <div className="contest-switch">
        <label htmlFor="contest-profile">대회 선택</label><select id="contest-profile" value={profileId} disabled={!ready || !!busy} onChange={event => { if (isProfileId(event.target.value)) onProfile(event.target.value); }}>
          {profiles.map(item => <option key={item.id} value={item.id}>{item.shortTitle}</option>)}
        </select>
      </div>
      <ContestSummary profile={profile} />
      <nav className="steps" aria-label="작성 단계">{steps.map((item, i) => <button key={item.id} type="button" aria-current={item.id === step ? 'step' : undefined} disabled={!canOpen(item.id)} onClick={() => navigate(item.id)}><span className="step-number">{i + 1}</span><span>{item.label}</span></button>)}</nav>
      {step !== 'setup' && <div className="intro"><h1>{active.title}</h1></div>}
      <div className="announcements" aria-live="polite">
        {saveIssue && <div className="inline-note alert-note">{saveIssue}</div>}
        {notice && <div className="inline-note">{notice}</div>}
        {step === 'draft' && changes.inputs && <div className="inline-note alert-note">기본 정보에 변경 사항이 있습니다. <button type="button" className="text-button" onClick={() => navigate('setup', 'generate-draft')}>초안에 반영하러 가기</button></div>}
      </div>
      {!ready && <div className="surface" role="status">저장한 프로젝트를 확인하고 있습니다…</div>}
      {ready && step === 'setup' && <ResearchForm profile={profile} values={project.inputs} errors={errors} onChange={setInput} onSubmit={generate} onExample={() => { if (JSON.stringify(project) !== JSON.stringify(initial) && !window.confirm('이 대회의 현재 프로젝트를 가상 예시로 바꿀까요?')) return; setProject({ ...newProject(profileId), inputs: contestExamples[profileId] ?? exampleResearch }); setEvidenceConfirmation(''); setErrors({}); setNotice('가상의 초등 연구 예시를 불러왔습니다.'); }} />}
      {ready && step === 'draft' && project.draft && <>
        <DraftEditor profile={profile} draft={project.draft} kind={kind} sectionId={sectionId} onKind={value => { setKind(value); setSectionId(''); }} onSelect={setSectionId} onEdit={editSection} onRevert={restoreSection} />
        <div className="step-actions"><button type="button" className="button light" onClick={() => navigate('evidence')}>실행 기록 입력</button><button type="button" className="button primary" onClick={() => navigate('export')}>점검·출력으로 이동 <span aria-hidden="true">→</span></button></div>
      </>}
      {ready && step === 'evidence' && <EvidenceForm profile={profile} evidence={project.evidence} hasDraft={hasDraft} inputsChanged={changes.inputs} pending={changes.evidence} saveLabel={saveLabel} confirmation={evidenceConfirmation}
        onChange={(evidence: Evidence) => { setEvidenceConfirmation(''); setProject(current => ({ ...current, evidence })); }}
        onApply={applyEvidence} onSetup={() => navigate('setup', 'generate-draft')} onSection={id => openSection('report', id)} />}
      {ready && step === 'export' && project.draft && <ExportPanel profile={profile} draft={project.draft} changes={changes} busy={busy} onDownload={download}
        onSetup={() => navigate('setup', 'generate-draft')} onEvidence={openEvidence} onSection={openSection} />}
    </main>
    <p className="ys-credit">© 2026 엽쌤. All rights reserved. · <a href="https://gmlduqzhd123-lab.github.io/YScode/">엽쌤의 다른 앱 보기 →</a></p>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}); });
}
