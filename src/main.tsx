import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { lockBackup, passwordMinLength, readLockedBackup, unlockBackup } from './backupCrypto';
import { QuickRecord, type QuickLesson } from './QuickRecord';
import { ErrorBoundary } from './ErrorBoundary';
import { ContestBar, SetupGuide, type SavedState } from './ContestBar';
import { useConfirm, usePassword } from './ConfirmDialog';
import { AccessGate } from './AccessGate';
import { DraftEditor, VersionPanel } from './DraftEditor';
import { ResearchForm } from './ResearchForm';
import { ProjectMenu } from './ProjectMenu';
import { addReview, makeReviewRequest, parseReviewFile, sectionComments, setCommentResolved, type ReviewRequest } from './review';
import { findingKey, scanProject, type Finding } from './privacy';
import { useProjectStore, type SaveIssue } from './useProjectStore';
import { downloadFile } from './download';
import {
  aiSections,
  reportCharts,
  markStat,
  statsSummary,
  researchTitle,
  acceptReview,
  editBasis,
  contestProgress,
  projectProgress,
  changedFields,
  regenerate,
  relinkLessons,
  automaticSection,
  tableBasis,
  legacySections,
  referenceLimit,
  type Reference,
  type DataTable,
  type Draft,
  contestExamples,
  evidenceEntered,
  newId,
  projectName,
  plannedLessons,
  revisionChanged,
  replaceDraft,
  evidenceIds,
  exampleResearch,
  exampleEvidence,
  blankEvidence,
  blankLesson,
  exportBlocker,
  newProject,
  updateReport,
  validateResearch,
  type Evidence,
  type Kind,
  type Project,
  type Research,
  type Section,
} from './research';
import { documentLabels, getProfile, isProfileId, profile as defaultProfile, profiles, type ProfileId } from './competition';
import {
  activeProjectPreference,
  allBackupPreference,
  backupPreference,
  backupReminderDue,
  reminderDismissedPreference,
  firstGuidePreference,
  formatBackup,
  profilePreference,
  readPreference,
  readSlot,
  writePreference,
} from './preferences';
import { updateEvent, isUpdateAvailable, registerServiceWorker } from './serviceWorker';
import {
  defaultSlot,
  deleteProject,
  isBlankProject,
  listAllProjects,
  listProjects,
  makeFullBackup,
  newSlot,
  parseBackup,
  parseFullBackup,
  planRestore,
  projectLimit,
  putProject,
  saveProject,
  type SavedProject,
} from './storage';
import { defaultTool, toolId } from './content';
import { exportablePhotos } from './photos';
import { getPhotos, photoFiles, photoIds, prunePhotos, restorePhotoFiles } from './photoStore';
import { readAiSuggestions } from './aiCheck';
import { useClaude } from './useClaude';
import './styles.css';

// Later steps and dialogs load on first use, and right after the first screen is up.
const loadEvidence = () => import('./EvidenceForm');
const loadExport = () => import('./ExportPanel');
const EvidenceForm = lazy(() => loadEvidence().then(module => ({ default: module.EvidenceForm })));
const ExportPanel = lazy(() => loadExport().then(module => ({ default: module.ExportPanel })));
const ReviewMode = lazy(() => import('./ReviewMode').then(module => ({ default: module.ReviewMode })));
const PrintPreview = lazy(() => import('./PrintPreview').then(module => ({ default: module.PrintPreview })));
const stepFallback = (
  <p className="step-loading" role="status">
    화면을 불러오는 중…
  </p>
);

const steps = [
  { id: 'setup', label: '연구 정보' },
  { id: 'draft', label: '초안 편집' },
  { id: 'evidence', label: '실행·근거' },
  { id: 'export', label: '점검·출력' },
] as const;
type Step = (typeof steps)[number]['id'];

const shortSave: Record<string, string> = {
  '저장 확인 중': '확인 중',
  '이 브라우저에 저장': '저장 전',
  '저장 중…': '저장 중',
  저장됨: '저장됨',
  '백업 필요': '백업 필요',
};

function App() {
  // A visitor without a remembered contest sees the contest cards first.
  const [firstVisit] = useState(() => !isProfileId(readPreference(profilePreference)));
  const [profileId, setProfile] = useState<ProfileId>(() => {
    const saved = readPreference(profilePreference);
    return isProfileId(saved) ? saved : defaultProfile.id;
  });
  const [slot, setSlot] = useState(() => readSlot(profileId));
  const [carriedNotice, setCarriedNotice] = useState('');
  return (
    <ProjectApp
      key={`${profileId}|${slot}`}
      profileId={profileId}
      slot={slot}
      initialNotice={carriedNotice}
      initialPicker={firstVisit && profileId === defaultProfile.id}
      onProfile={next => {
        writePreference(profilePreference, next);
        setCarriedNotice('');
        setProfile(next);
        setSlot(readSlot(next));
      }}
      onSlot={(next, message) => {
        writePreference(activeProjectPreference(profileId), next);
        setCarriedNotice(message);
        setSlot(next);
      }}
    />
  );
}

function ProjectApp({
  profileId,
  slot,
  initialPicker,
  initialNotice,
  onProfile,
  onSlot,
}: {
  profileId: ProfileId;
  slot: string;
  initialPicker: boolean;
  initialNotice: string;
  onProfile: (id: ProfileId) => void;
  onSlot: (slot: string, message: string) => void;
}) {
  const [initial] = useState(() => newProject(profileId));
  const profile = getProfile(profileId);
  const labels = documentLabels(profile);
  const [step, setStep] = useState<Step>('setup');
  const [kind, setKind] = useState<Kind>('plan');
  const [sectionId, setSectionId] = useState('');
  const store = useProjectStore(profileId, slot, initial);
  const { project, setProject, ready, saveLabel, saveIssue, externalUpdate, persisted } = store;
  const [notice, setNotice] = useState(initialNotice);
  const [evidenceConfirmation, setEvidenceConfirmation] = useState('');
  const [focusTarget, setFocusTarget] = useState('');
  const [errors, setErrors] = useState<Partial<Record<keyof Research, string>>>({});
  const [busy, setBusy] = useState<Kind | null>(null);
  const [preview, setPreview] = useState<Kind | null>(null);
  const closePreview = useCallback(() => setPreview(null), []);
  const [projectMenu, setProjectMenu] = useState(false);
  const [reviewRequest, setReviewRequest] = useState<ReviewRequest | null>(null);
  const closeReview = useCallback(() => setReviewRequest(null), []);
  const closeProjectMenu = useCallback(() => setProjectMenu(false), []);
  const [pickerOpen, setPickerOpen] = useState(initialPicker);
  const [savedProjects, setSavedProjects] = useState<SavedState>({});
  const { ask, dialog } = useConfirm();
  const { askPassword, passwordDialog } = usePassword();
  // The home-screen shortcut opens ./#quick: the quick lesson record of the open project.
  const [quickOpen, setQuickOpen] = useState(false);
  useEffect(() => {
    const open = () => {
      if (window.location.hash !== '#quick') return;
      setQuickOpen(true);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, []);
  function saveQuick(lesson: QuickLesson) {
    setProject(current => ({
      ...current,
      evidence: { ...current.evidence, lessons: [...current.evidence.lessons, { ...blankLesson, ...lesson, id: newId() }] },
    }));
    setQuickOpen(false);
    setNotice(
      `${lesson.date ? `${lesson.date} ` : ''}수업 기록을 실행·근거에 추가했습니다. 보고서에 넣으려면 실행·근거에서 ‘보고서에 기록 반영’을 눌러 주세요.`,
    );
  }
  const [undo, setUndo] = useState<{ kind: Kind; section: Section } | null>(null);
  const [projectBackup, setLastBackup] = useState(() => readPreference(backupPreference(profileId, slot)));
  const [allBackup, setAllBackup] = useState(() => readPreference(allBackupPreference));
  const lastBackup =
    [projectBackup, allBackup]
      .filter((value): value is string => Boolean(value) && !Number.isNaN(Date.parse(value!)))
      .sort((a, b) => Date.parse(a) - Date.parse(b))
      .at(-1) ?? null;
  const [listVersion, setListVersion] = useState(0);
  const [projectList, setProjectList] = useState<SavedProject[]>([]);
  const [guideSeen, setGuideSeen] = useState(() => Boolean(readPreference(firstGuidePreference)));
  const [reminderClosed, setReminderClosed] = useState(() => readPreference(reminderDismissedPreference));
  const [historyOpen, setHistoryOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [revisionLater, setRevisionLater] = useState(false);
  const [updateReady, setUpdateReady] = useState(isUpdateAvailable);
  useEffect(() => {
    const show = () => setUpdateReady(true);
    window.addEventListener(updateEvent, show);
    return () => window.removeEventListener(updateEvent, show);
  }, []);
  const inputFile = useRef<HTMLInputElement>(null);
  const openedSaved = useRef(false);

  useEffect(() => {
    // Continue where the teacher left off once the saved project arrives.
    if (!ready || openedSaved.current) return;
    openedSaved.current = true;
    if (project.draft) setStep('draft');
  }, [ready, project.draft]);

  useEffect(() => {
    if (!pickerOpen) return;
    let active = true;
    Promise.all(
      profiles.map(item =>
        listProjects(item.id)
          .then(list => [item.id, contestProgress(list)] as const)
          .catch(() => [item.id, ''] as const),
      ),
    ).then(entries => {
      if (active) setSavedProjects(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [pickerOpen, listVersion]);

  useEffect(() => {
    // The list is read when the page opens and each time the project menu opens.
    if (!ready || (projectList.length && !projectMenu)) return;
    let active = true;
    listProjects(profileId)
      .then(list => {
        if (active) setProjectList(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ready, projectMenu, profileId]); // eslint-disable-line react-hooks/exhaustive-deps

  const pruned = useRef(false);
  useEffect(() => {
    // Once a session, photos that no saved project uses any more are removed from the photo store.
    if (!ready || pruned.current) return;
    pruned.current = true;
    listAllProjects()
      .then(saved => {
        const keep = new Set<string>();
        for (const item of [...saved.map(entry => entry.project), project]) photoIds(item).forEach(id => keep.add(id));
        return prunePhotos(keep);
      })
      .catch(() => {
        /* Cleaning up can wait for the next visit. */
      });
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // The teacher's own timing starts with the first thing written; it stays in this browser and the backup.
    if (ready && !project.stats?.startedAt && projectProgress(project)) setProject(current => markStat(current, 'startedAt'));
  }, [ready, project, setProject]);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      void loadEvidence();
      void loadExport();
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    if (!focusTarget) return;
    // A step that loads on first use shows its target a moment later, so look again for up to 2 s.
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      const target = document.getElementById(focusTarget);
      if (!target && tries++ < 120) {
        frame = requestAnimationFrame(attempt);
        return;
      }
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
      setFocusTarget('');
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  }, [focusTarget]);

  const changes = changedFields(project.draft, project.inputs, project.evidence);
  const hasDraft = project.draft !== null;
  const canOpen = (next: Step) => next === 'setup' || next === 'evidence' || hasDraft;
  const titles: Record<Step, string> = {
    setup: '연구 기본 정보',
    draft: `${labels.plan}·${labels.report} 초안`,
    evidence: '실행과 검증 자료 기록',
    export: '작성 상태 확인 및 한글 출력',
  };
  const stepState = (id: Step): 'done' | 'attention' | null => {
    if (id === 'setup') return changes.inputs ? 'attention' : hasDraft ? 'done' : null;
    if (id === 'evidence')
      return hasDraft && changes.evidence ? 'attention' : hasDraft && evidenceEntered(project.evidence) ? 'done' : null;
    return null;
  };
  // The open project replaces its stored copy, and projects with nothing written are left out.
  const projects = [
    ...projectList.filter(item => item.slot !== slot && projectProgress(item.project)),
    { slot, project, savedAt: undefined },
  ].sort((a, b) => (a.slot === defaultSlot(profileId) ? -1 : b.slot === defaultSlot(profileId) ? 1 : 0));
  const allEntries = { ...savedProjects, [profileId]: contestProgress(projects) };
  const allFindings = scanProject(project.inputs, project.evidence, project.draft, labels);
  // Only caution-level findings can be marked as not identifying; certain ones always stay.
  const findings = allFindings.filter(item => item.level === 'high' || !project.ignoredFindings.includes(findingKey(item)));
  const claude = useClaude({ project, setProject, profileId, slot, kind, changes, findings, ask, setNotice, openSection, setUndo });
  const ignoredCount = allFindings.length - findings.length;
  const showBackupReminder =
    ready &&
    backupReminderDue({
      hasDraft,
      persisted,
      lastBackup,
      dismissedAt: reminderClosed,
      firstDraftAt: project.stats?.firstDraftAt,
      exported: Boolean(project.stats?.exported?.plan || project.stats?.exported?.report),
    });
  const issueText: Record<Exclude<SaveIssue, ''>, string> = {
    unavailable: '브라우저 저장소를 열 수 없습니다. 작성한 내용은 프로젝트 백업으로 보관하세요.',
    conflict: '다른 탭에서 이 대회의 작업을 먼저 저장해서 이 탭의 저장을 멈췄습니다. 이 탭의 내용이 필요하면 먼저 백업을 내려받으세요.',
    failed: '브라우저 저장에 실패했습니다. 새로고침 전에 프로젝트 백업을 내려받으세요.',
  };

  async function reloadFromOtherTab() {
    if (
      store.hasUnsaved() &&
      !(await ask({
        title: '다른 탭의 최신 내용을 불러올까요?',
        message: '이 탭에서 저장되지 않은 내용은 사라집니다. 필요하면 먼저 백업을 내려받으세요.',
        confirmLabel: '최신 내용 불러오기',
        danger: true,
      }))
    )
      return;
    try {
      const next = await store.reloadSaved();
      setEvidenceConfirmation('');
      setErrors({});
      setUndo(null);
      navigate(next.draft ? step : 'setup');
      setNotice('다른 탭에서 저장한 최신 내용을 불러왔습니다.');
    } catch {
      setNotice('저장된 내용을 읽을 수 없습니다. 이 탭의 내용을 백업으로 내려받아 두세요.');
    }
  }

  function openFinding(finding: Finding) {
    if (finding.target.step === 'draft') openSection(finding.target.kind, finding.target.sectionId);
    else if (finding.target.step === 'setup') navigate('setup', 'generate-draft');
    else navigate('evidence');
    setNotice(`‘${finding.match}’(${finding.type})을 찾아 지우거나 익명으로 바꿔 주세요.`);
  }

  function ignoreFinding(finding: Finding) {
    const key = findingKey(finding);
    setProject(current =>
      current.ignoredFindings.includes(key) ? current : { ...current, ignoredFindings: [...current.ignoredFindings, key].slice(-200) },
    );
    setNotice(`‘${finding.match}’을 식별 정보가 아닌 표현으로 표시했습니다. 같은 표현은 다시 표시하지 않습니다.`);
  }

  /** Fields chosen from a plan the teacher wrote; cited works go to the evidence's reference list. */
  function importPlan(patch: Partial<Research>, references: Omit<Reference, 'id'>[]) {
    const fields = Object.keys(patch).length;
    setProject(current => {
      const existing = current.evidence.references ?? [];
      const added = references
        .filter(item => !existing.some(other => other.title.trim() === item.title.trim() && other.author.trim() === item.author.trim()))
        .map(item => ({ ...item, id: newId() }));
      return {
        ...current,
        inputs: { ...current.inputs, ...patch },
        evidence: added.length ? { ...current.evidence, references: [...existing, ...added].slice(0, referenceLimit) } : current.evidence,
      };
    });
    setErrors({});
    setNotice(
      `계획서에서 ${fields ? `${fields}개 항목` : ''}${fields && references.length ? '과 ' : ''}${references.length ? `참고문헌 ${references.length}건` : ''}을 넣었습니다. 내용을 확인한 뒤 초안을 만들어 주세요.`,
    );
  }

  async function downloadBackup() {
    // Photos travel with the backup as JPEG data, so another device gets them back.
    const files = await photoFiles(photoIds(project)).catch(() => ({}));
    const value = Object.keys(files).length ? { ...project, photoFiles: files } : project;
    downloadFile(
      new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' }),
      `${profile.title} ${projects.length > 1 ? `${projectName(project)} ` : ''}연구 프로젝트 백업.json`.replace(/[\\/:*?"<>|]/g, ' '),
    );
    const now = new Date().toISOString();
    writePreference(backupPreference(profileId, slot), now);
    setLastBackup(now);
  }

  function showRules() {
    const details = document.getElementById('contest-details') as HTMLDetailsElement | null;
    if (!details) return;
    details.open = true;
    details.scrollIntoView({ block: 'start' });
    details.querySelector('summary')?.focus({ preventScroll: true });
  }

  function selectProfile(id: ProfileId) {
    if (id === profileId) {
      writePreference(profilePreference, id);
      setPickerOpen(false);
      return;
    }
    onProfile(id);
  }

  function navigate(next: Step, target?: string) {
    setNotice('');
    setUndo(null);
    setStep(next);
    if (target) setFocusTarget(target);
    else window.scrollTo(0, 0);
  }

  function openSection(documentKind: Kind, id: string) {
    setSummaryOpen(false);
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

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const newErrors = validateResearch(project.inputs);
    setErrors(newErrors);
    if (Object.keys(newErrors).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      setNotice('필수 입력을 확인해 주세요.');
      return;
    }
    let evidence = project.evidence;
    let generated = regenerate(project.inputs, evidence, profileId, project.draft);
    let relinked = 0;
    if (project.draft) {
      // A new plan can rename or renumber lessons that the execution records point at.
      const relink = relinkLessons(evidence.lessons, plannedLessons(project.draft.plan), plannedLessons(generated.plan));
      if (
        relink.moves.length &&
        (await ask({
          title: '실행 기록의 계획 차시를 새 계획에 연결할까요?',
          message: `새 계획에서 차시 이름이 바뀌었습니다.\n${relink.moves
            .slice(0, 6)
            .map(move => `· ${move.from} → ${move.to}`)
            .join(
              '\n',
            )}${relink.moves.length > 6 ? `\n· 외 ${relink.moves.length - 6}개` : ''}\n그대로 두면 실행·근거 단계에서 직접 다시 고를 수 있습니다.`,
          confirmLabel: '새 차시에 연결',
          cancelLabel: '그대로 두기',
        }))
      ) {
        evidence = { ...evidence, lessons: relink.lessons };
        generated = regenerate(project.inputs, evidence, profileId, project.draft);
        relinked = relink.moves.length;
      }
    }
    setProject(current =>
      markStat(
        { ...replaceDraft({ ...current, evidence }, generated, '초안 다시 만들기 전'), profileRevision: profile.revision },
        'firstDraftAt',
      ),
    );
    setEvidenceConfirmation('');
    setKind('plan');
    setSectionId('');
    navigate('draft');
    setNotice(
      `${labels.plan}·${labels.report} 초안을 만들었습니다.${relinked ? ` 실행 기록 ${relinked}개 차시를 새 계획에 연결했습니다.` : ''}`,
    );
  }

  function setInput(key: keyof Research, value: string) {
    setProject(current => ({ ...current, inputs: { ...current.inputs, [key]: value } }));
    setErrors(current => ({ ...current, [key]: undefined }));
  }

  function openLocked() {
    navigate('setup', 'generate-draft');
    setNotice('초안을 먼저 만들어 주세요. 기본 정보를 입력하고 초안 만들기를 누르면 초안 편집과 점검·출력이 열립니다.');
  }

  function editSummary(index: number, value: string | null) {
    setProject(current => {
      if (!current.draft) return current;
      const length = Math.max(index + 1, current.draft.summary?.length ?? 0);
      const summary = Array.from({ length }, (_, i) => (i === index ? value : (current.draft!.summary?.[i] ?? null)));
      const { summary: _, ...rest } = current.draft;
      return { ...current, draft: summary.some(item => item !== null) ? { ...rest, summary } : rest };
    });
  }

  function editSection(section: string, text: string) {
    setUndo(null);
    const lines = text.split(/\n{2,}/);
    const paragraphs = lines.length > 50 ? [...lines.slice(0, 49), lines.slice(49).join('\n\n')] : lines;
    setProject(current =>
      current.draft
        ? {
            ...current,
            // The first edit remembers which automatic content it started from, so later evidence changes can be flagged.
            draft: {
              ...current.draft,
              [kind]: current.draft[kind].map(item =>
                item.id === section
                  ? {
                      ...item,
                      paragraphs,
                      edited: true,
                      basis: item.edited ? item.basis : editBasis(current.draft!, kind, item, profileId),
                    }
                  : item,
              ),
            },
          }
        : current,
    );
  }

  function editTable(section: string, table: DataTable) {
    setUndo(null);
    setProject(current => {
      if (!current.draft) return current;
      const plan = kind === 'plan' ? current.draft.plan : null;
      const sections = current.draft[kind].map(item =>
        item.id === section
          ? { ...item, table, tableEdited: true, tableBasis: item.tableEdited ? item.tableBasis : tableBasis(item.table) }
          : item,
      );
      let draft: Draft = { ...current.draft, [kind]: sections };
      let evidence = current.evidence;
      // Renaming lessons in the schedule keeps execution records on the same rows.
      if (plan && section === 'schedule') {
        const from = plannedLessons(plan);
        const to = plannedLessons(sections);
        if (from.length === to.length && from.some((name, i) => name !== to[i])) {
          evidence = { ...evidence, lessons: relinkLessons(evidence.lessons, from, to).lessons };
          draft = updateReport(draft, { ...draft.evidence, lessons: relinkLessons(draft.evidence.lessons, from, to).lessons }, profileId);
        }
      }
      return { ...current, evidence, draft };
    });
    setNotice('표를 고쳤습니다. 고친 표는 초안을 다시 만들어도 유지됩니다.');
  }

  async function revertTable(section: string) {
    if (!project.draft) return;
    const previous = project.draft[kind].find(item => item.id === section);
    if (
      !previous?.tableEdited ||
      !(await ask({
        title: '이 표를 자동 표로 되돌릴까요?',
        message: '직접 고친 표가 지금 기록으로 만든 자동 표로 바뀝니다. 바로 다음에 실행 취소할 수 있습니다.',
        confirmLabel: '되돌리기',
      }))
    )
      return;
    const automatic = automaticSection(project.draft, kind, section, profileId);
    setProject(current =>
      current.draft
        ? {
            ...current,
            draft: {
              ...current.draft,
              [kind]: current.draft[kind].map(item => {
                if (item.id !== section) return item;
                const { table: _table, tableEdited: _edited, tableBasis: _basis, tableReview: _review, ...rest } = item;
                return automatic?.table ? { ...rest, table: automatic.table } : rest;
              }),
            },
          }
        : current,
    );
    setNotice('');
    setUndo({ kind, section: previous });
  }

  function takeReviewTable(section: string) {
    setProject(current =>
      current.draft
        ? {
            ...current,
            draft: {
              ...current.draft,
              [kind]: current.draft[kind].map(item => {
                if (item.id !== section || !item.tableReview) return item;
                const { table: _table, tableEdited: _edited, tableBasis: _basis, tableReview, ...rest } = item;
                return tableReview.rows.length ? { ...rest, table: tableReview } : rest;
              }),
            },
          }
        : current,
    );
    setNotice('표를 새 근거로 만든 자동 표로 바꿨습니다.');
  }

  async function renewLegacy() {
    if (!project.draft) return;
    const list = legacySections(project.draft, profileId);
    const edited = list.filter(item => item.edited);
    if (
      !list.length ||
      !(await ask({
        title: '이전 버전의 안내 문장을 새 문안으로 바꿀까요?',
        message: `자동 문안 그대로인 절은 지금 버전의 문안으로 다시 만듭니다. 이전 초안은 버전 기록에 남습니다.${edited.length ? `\n직접 편집한 절 ${edited.length}개(${edited.map(item => item.title).join(', ')})는 그대로 두니, 본문에 남은 안내 문장을 직접 지워 주세요.` : ''}`,
        confirmLabel: '새 문안으로 다시 만들기',
      }))
    )
      return;
    const base = project.draft;
    const generated = regenerate(base.inputs, base.evidence, profileId, base);
    setProject(current => replaceDraft(current, generated, '새 문안으로 바꾸기 전'));
    const left = legacySections(generated, profileId).length;
    setNotice(
      left
        ? `새 문안으로 다시 만들었습니다. 직접 편집한 절 ${left}개에 이전 안내 문장이 남아 있습니다.`
        : '새 문안으로 다시 만들었습니다. 이전 초안은 버전 기록에 남겼습니다.',
    );
  }

  function confirmReview(section: string) {
    setProject(current =>
      current.draft
        ? {
            ...current,
            draft: { ...current.draft, [kind]: current.draft[kind].map(item => (item.id === section ? acceptReview(item) : item)) },
          }
        : current,
    );
    setNotice('고친 문장을 유지하고 근거 재확인을 마쳤습니다.');
  }

  async function restoreSection(section: string) {
    if (!project.draft) return;
    const previous = project.draft[kind].find(item => item.id === section);
    if (
      !previous ||
      !(await ask({
        title: '이 절을 자동 문안으로 되돌릴까요?',
        message: '직접 편집한 문장이 자동 문안으로 바뀝니다. 바로 다음에 실행 취소할 수 있습니다.',
        confirmLabel: '되돌리기',
      }))
    )
      return;
    const automatic = automaticSection(project.draft, kind, section, profileId);
    if (!automatic) return;
    setProject(current =>
      current.draft
        ? {
            ...current,
            draft: { ...current.draft, [kind]: current.draft[kind].map(item => (item.id === section ? automatic : item)) },
          }
        : current,
    );
    setNotice('');
    setUndo({ kind, section: previous });
  }

  function undoRestore() {
    if (!undo) return;
    setProject(current =>
      current.draft
        ? {
            ...current,
            draft: {
              ...current.draft,
              [undo.kind]: current.draft[undo.kind].map(item => (item.id === undo.section.id ? undo.section : item)),
            },
          }
        : current,
    );
    setUndo(null);
    setNotice('직접 고친 내용을 되살렸습니다.');
  }

  async function restoreVersion(id: string) {
    const version = project.history.find(item => item.id === id);
    if (
      !version ||
      !(await ask({
        title: '이 버전으로 초안을 되돌릴까요?',
        message: `${version.reason} 상태로 계획서와 보고서를 바꿉니다. 지금 초안은 버전 기록에 남고, 연구 정보와 실행 기록은 그대로입니다.`,
        confirmLabel: '복원',
      }))
    )
      return;
    setProject(current => replaceDraft(current, version.draft, '버전 복원 전'));
    setHistoryOpen(false);
    setUndo(null);
    setNotice('선택한 버전으로 초안을 되돌렸습니다. 바뀐 내용은 버전 기록에서 다시 되돌릴 수 있습니다.');
  }

  function applyRevision() {
    if (!project.draft) {
      setProject(current => ({ ...current, profileRevision: profile.revision }));
      return;
    }
    const base = project.draft;
    const generated = regenerate(base.inputs, base.evidence, profileId, base);
    setProject(current => ({ ...replaceDraft(current, generated, '기준 갱신 전'), profileRevision: profile.revision }));
    const same = JSON.stringify(base) === JSON.stringify(generated);
    setNotice(
      same
        ? '새 기준으로 초안을 다시 만들었습니다. 바뀐 문장은 없습니다.'
        : '새 기준으로 초안을 다시 만들었습니다. 직접 편집한 문장은 유지했고, 이전 초안은 버전 기록에 남겼습니다.',
    );
  }

  async function loadExample(full = false) {
    if (
      projectProgress(project) &&
      !(await ask({
        title: '현재 프로젝트를 가상 예시로 바꿀까요?',
        message: `${profile.title}에서 작성한 내용이 예시로 바뀝니다. 필요하면 먼저 프로젝트 메뉴에서 백업을 내려받으세요.`,
        confirmLabel: '예시로 바꾸기',
        danger: true,
      }))
    )
      return;
    setProject({
      ...newProject(profileId),
      inputs: contestExamples[profileId] ?? exampleResearch,
      evidence: full ? exampleEvidence(profileId) : blankEvidence,
    });
    setEvidenceConfirmation('');
    setErrors({});
    setNotice(
      full
        ? '실행 기록과 사전·사후 집계까지 채운 가상 예시를 불러왔습니다. 초안을 만들면 보고서의 결과 절까지 볼 수 있습니다.'
        : '가상의 초등 연구 예시를 불러왔습니다.',
    );
  }

  async function switchProject(next: string) {
    setProjectMenu(false);
    if (next === slot) return;
    await store.flush();
    const target = projects.find(item => item.slot === next);
    onSlot(next, target ? `‘${projectName(target.project)}’ 프로젝트를 열었습니다.` : '');
  }

  async function createProject() {
    setProjectMenu(false);
    await store.flush();
    onSlot(
      newSlot(profileId, newId()),
      `${profile.title}에 새 프로젝트를 만들었습니다. 이전 프로젝트는 프로젝트 메뉴에서 다시 열 수 있습니다.`,
    );
  }

  async function duplicateProject() {
    setProjectMenu(false);
    const target = newSlot(profileId, newId());
    const name = `${projectName(project)} 복사본`.slice(0, 80);
    try {
      await store.flush();
      await saveProject({ ...project, name }, 0, target);
      onSlot(target, `프로젝트를 복제해 열었습니다(‘${name}’). 원본은 프로젝트 메뉴에서 다시 열 수 있습니다.`);
    } catch {
      setNotice('프로젝트를 복제하지 못했습니다. 브라우저 저장소를 확인하거나 백업을 내려받아 주세요.');
    }
  }

  async function resetProject() {
    setProjectMenu(false);
    const others = projects.filter(item => item.slot !== slot);
    if (
      !(await ask({
        title: '이 프로젝트를 삭제할까요?',
        message: `이 브라우저에 저장된 ‘${projectName(project)}’ 작업이 지워집니다. ${others.length ? '같은 대회의 다른 프로젝트와 ' : ''}다른 대회의 작업은 그대로 남습니다.`,
        confirmLabel: '삭제',
        danger: true,
      }))
    )
      return;
    if (slot !== defaultSlot(profileId) || others.length) {
      // Removing the record and opening another project; the first project's key simply reads as empty later.
      store.stop();
      try {
        await store.flush();
        await deleteProject(slot);
      } catch {
        setNotice('프로젝트를 삭제하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.');
        return;
      }
      onSlot(others[0]?.slot ?? defaultSlot(profileId), '프로젝트를 삭제했습니다.');
      return;
    }
    setProject(newProject(profileId));
    setEvidenceConfirmation('');
    setErrors({});
    navigate('setup');
    setNotice('프로젝트를 초기화했습니다.');
  }

  function applyEvidence() {
    if (!project.draft) return;
    if (changes.inputs) {
      setNotice('기본 정보의 변경 내용을 반영하려면 연구 정보에서 초안을 갱신해 주세요.');
      return;
    }
    const edited = project.draft.report.some(section => section.edited && evidenceIds.has(section.id));
    setProject(current =>
      current.draft ? replaceDraft(current, updateReport(current.draft, current.evidence, profileId), '실행 기록 반영 전') : current,
    );
    setEvidenceConfirmation(
      edited ? '보고서 표를 갱신했습니다. 직접 편집한 본문은 유지했습니다.' : '보고서의 실천 과정과 결과에 기록을 반영했습니다.',
    );
    setFocusTarget('evidence-confirmation');
  }

  async function download(kind: Kind, format: 'hwpx' | 'docx' = 'hwpx') {
    if (!project.draft || exportBlocker(kind, changes) || busy) return;
    const unchecked = aiSections(project.draft, kind);
    if (unchecked.length) {
      setNotice(
        `AI 제안을 반영하고 확인하지 않은 절(${unchecked.map(item => item.title).join(', ')})이 있어 ${labels[kind]}를 만들지 않았습니다. 초안 편집에서 읽고 ‘확인 완료’를 눌러 주세요.`,
      );
      return;
    }
    setBusy(kind);
    try {
      // The writers and their templates load only when a teacher downloads a file.
      const missing = () => {
        throw new Error('파일 생성 모듈을 불러오지 못했습니다. 새 버전이 배포되었을 수 있으니 새로고침한 뒤 다시 시도해 주세요.');
      };
      const figures = kind === 'report' ? exportablePhotos(project.draft.evidence) : [];
      const blobs = await getPhotos(figures.map(photo => photo.id)).catch(() => new Map<string, Blob>());
      const charts = kind === 'report' ? reportCharts(project.draft.evidence, project.draft.inputs.count) : [];
      const drawn = charts.length ? await (await import('./charts').catch(missing)).chartImages(charts) : new Map<string, Blob>();
      const images = new Map(
        await Promise.all([...blobs, ...drawn].map(async ([id, blob]) => [id, new Uint8Array(await blob.arrayBuffer())] as const)),
      );
      const file =
        format === 'hwpx'
          ? await (await import('./hwpx').catch(missing)).makeHwpx(project.draft, kind, profileId, images)
          : await (await import('./docx').catch(missing)).makeDocx(project.draft, kind, profileId, images);
      downloadFile(file, `${profile.title} ${labels[kind]}.${format}`);
      setProject(current => markStat(current, kind));
      const missingPhotos = figures.length - blobs.size;
      setNotice(
        `${labels[kind]} ${format.toUpperCase()}를 내려받았습니다.${figures.length ? ` 수업 사진 ${blobs.size}장을 넣었습니다.` : ''}${drawn.size ? ` 사전·사후 그래프 ${drawn.size}개를 넣었습니다.` : ''}${missingPhotos ? ` 사진 파일을 찾지 못한 ${missingPhotos}장은 설명만 남겼습니다.` : ''}`,
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '파일 생성에 실패했습니다.');
    } finally {
      setBusy(null);
    }
  }

  function requestReview() {
    if (!project.draft) return;
    const certain = findings.filter(item => item.level === 'high');
    if (certain.length) {
      setNotice(
        `확실한 식별 정보 ${certain.length}건(${certain
          .slice(0, 3)
          .map(item => item.match)
          .join(', ')})이 남아 있어 검토 요청 파일을 만들지 않았습니다. 지운 뒤 다시 시도해 주세요.`,
      );
      return;
    }
    const request = makeReviewRequest(project, labels, researchTitle(project.draft.inputs), newId());
    downloadFile(
      new Blob([JSON.stringify(request, null, 2)], { type: 'application/json;charset=utf-8' }),
      `${profile.title} 검토 요청.json`,
    );
    setNotice(
      '검토 요청 파일을 내려받았습니다. 동료가 이 앱의 프로젝트 메뉴 ‘백업 불러오기’로 열고 의견 파일을 보내 주면, 같은 메뉴로 불러와 절마다 확인할 수 있습니다. 파일에는 계획서·보고서 본문만 담겼습니다.',
    );
  }

  function resolveComment(reviewId: string, index: number, resolved: boolean) {
    setProject(current => setCommentResolved(current, reviewId, index, resolved));
  }

  async function downloadAllBackup(locked = false) {
    setProjectMenu(false);
    const password = locked
      ? await askPassword({
          title: '비밀번호로 잠근 전체 백업',
          message: `백업 파일을 이 비밀번호로 잠급니다. 파일을 연 사람도 비밀번호 없이는 내용을 볼 수 없습니다. 비밀번호를 잊으면 누구도 열 수 없으니 따로 적어 두세요(${passwordMinLength}자 이상).`,
          confirmLabel: '잠가서 내려받기',
          repeat: true,
          minLength: passwordMinLength,
        })
      : null;
    if (locked && password === null) return;
    try {
      await store.flush();
      const saved = await listAllProjects();
      // The open project may hold edits the store has not written yet.
      const entries = saved.some(item => item.slot === slot)
        ? saved.map(item => (item.slot === slot ? project : item.project))
        : [...saved.map(item => item.project), project];
      const projects = entries.filter(item => !isBlankProject(item));
      if (!projects.length) {
        setNotice('아직 백업할 작업이 없습니다.');
        return;
      }
      const now = new Date().toISOString();
      const ids = new Set(projects.flatMap(item => [...photoIds(item)]));
      const files = await photoFiles(ids).catch(() => ({}));
      const text = makeFullBackup(projects, now, files);
      downloadFile(
        new Blob([password ? await lockBackup(text, password) : text], { type: 'application/json;charset=utf-8' }),
        `연구대회 작업실 전체 백업${password ? '(잠금)' : ''} ${now.slice(0, 10)}.json`,
      );
      writePreference(allBackupPreference, now);
      setAllBackup(now);
      const contests = new Set(projects.map(item => item.profileId)).size;
      setNotice(
        `대회 ${contests}개의 프로젝트 ${projects.length}개를 한 파일로${password ? ' 비밀번호로 잠가' : ''} 내려받았습니다. 다른 기기에서는 프로젝트 메뉴의 ‘백업 불러오기’로 한 번에 옮길 수 있습니다.`,
      );
    } catch {
      setNotice('전체 백업을 만들지 못했습니다. 프로젝트마다 ‘백업 다운로드’로 내려받아 주세요.');
    }
  }

  async function restoreAll(incoming: Project[], files: unknown) {
    await store.flush();
    const saved = (await listAllProjects()).filter(item => item.slot !== slot);
    const plan = planRestore([...saved, { slot, project }], incoming, newId);
    const skipped = [
      plan.duplicates ? `이미 있거나 빈 프로젝트 ${plan.duplicates}개는 건너뛰었습니다.` : '',
      plan.overLimit ? `대회마다 최대 ${projectLimit}개를 넘는 ${plan.overLimit}개는 추가하지 않았습니다.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    if (!plan.writes.length) {
      setNotice(`전체 백업에서 새로 추가할 프로젝트가 없습니다. ${skipped}`.trim());
      return;
    }
    const contests = new Set(plan.writes.map(item => item.project.profileId)).size;
    if (
      !(await ask({
        title: '전체 백업을 불러올까요?',
        message: `대회 ${contests}개의 프로젝트 ${plan.writes.length}개를 이 브라우저에 추가합니다. 이미 작성한 프로젝트는 지우거나 덮어쓰지 않습니다.`,
        confirmLabel: '불러오기',
      }))
    )
      return;
    const opened = plan.writes.find(item => item.slot === slot);
    await restorePhotoFiles(files, new Set(plan.writes.flatMap(item => [...photoIds(item.project)]))).catch(() => 0);
    let failed = 0;
    for (const item of plan.writes) {
      if (item === opened) continue;
      await putProject(item.project, item.slot).catch(() => {
        failed += 1;
      });
    }
    if (opened) {
      setProject(opened.project);
      navigate(opened.project.draft ? 'draft' : 'setup');
    }
    setProjectList(await listProjects(profileId).catch(() => projectList));
    setListVersion(value => value + 1);
    const others = plan.writes.some(item => item.project.profileId !== profileId)
      ? ' 다른 대회의 프로젝트는 대회를 바꾼 뒤 프로젝트 메뉴에서 열 수 있습니다.'
      : '';
    setNotice(
      `전체 백업에서 프로젝트 ${plan.writes.length - failed}개를 추가했습니다.${failed ? ` ${failed}개는 저장하지 못했습니다.` : ''} ${skipped}${others}`
        .replace(/\s+/g, ' ')
        .trim(),
    );
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      // Backups with photos are larger: about 0.3 MB a photo.
      if (file.size > 200_000_000) throw new Error('200MB 이하의 연구 프로젝트 백업을 선택해 주세요.');
      let text = await file.text();
      const locked = readLockedBackup(text);
      if (locked) {
        setProjectMenu(false);
        const password = await askPassword({
          title: '잠긴 백업 열기',
          message: '비밀번호로 잠근 백업 파일입니다. 잠글 때 쓴 비밀번호를 입력해 주세요.',
          confirmLabel: '열기',
          repeat: false,
          minLength: 1,
        });
        if (password === null) return;
        text = await unlockBackup(locked, password);
      }
      if (readAiSuggestions(text).matched) {
        setProjectMenu(false);
        if (!project.draft) {
          setNotice('초안을 만든 뒤 AI 제안을 불러올 수 있습니다.');
          return;
        }
        navigate('export');
        claude.openSuggestions(text);
        return;
      }
      const review = parseReviewFile(text);
      if (review?.type === 'request') {
        setProjectMenu(false);
        setReviewRequest(review.request);
        return;
      }
      if (review?.type === 'reply') {
        setProjectMenu(false);
        const result = addReview(project, review.reply, newId());
        if (!result.added) {
          setNotice('이미 불러온 검토 의견입니다.');
          return;
        }
        setProject(result.project);
        setNotice(
          `${review.reply.reviewer || '동료'}의 검토 의견 ${review.reply.comments.length}건을 불러왔습니다. 초안 편집에서 절마다 확인할 수 있습니다.`,
        );
        return;
      }
      const all = parseFullBackup(text);
      const files = (JSON.parse(text) as { photoFiles?: unknown }).photoFiles;
      if (all) {
        setProjectMenu(false);
        await restoreAll(all, files);
        return;
      }
      if (file.size > 40_000_000) throw new Error('40MB 이하의 연구 프로젝트 백업을 선택해 주세요.');
      const restored = parseBackup(text);
      if (restored.profileId !== profileId)
        throw new Error(`대회 선택에서 ${getProfile(restored.profileId).title}을 선택한 뒤 백업을 불러오세요.`);
      setProjectMenu(false);
      if (
        projectProgress(project) &&
        !(await ask({
          title: '현재 작업을 백업 파일로 바꿀까요?',
          message: `${profile.title}에서 작성 중인 내용이 백업 파일의 내용으로 바뀝니다.`,
          confirmLabel: '불러오기',
          danger: true,
        }))
      )
        return;
      const photos = await restorePhotoFiles(files, photoIds(restored)).catch(() => 0);
      setProject(restored);
      setEvidenceConfirmation('');
      setProjectMenu(false);
      setErrors({});
      navigate(restored.draft ? 'draft' : 'setup');
      setKind('plan');
      setSectionId('');
      setNotice(`연구 프로젝트를 불러왔습니다.${photos ? ` 수업 사진 ${photos}장도 함께 불러왔습니다.` : ''}`);
    } catch (error) {
      setNotice(
        error instanceof SyntaxError
          ? '백업 파일의 JSON 형식을 읽을 수 없습니다.'
          : error instanceof Error
            ? error.message
            : '백업을 읽을 수 없습니다.',
      );
    }
  }

  const saveStatus = (extra: string) => (
    <span className={`save-state ${extra}`} role="status">
      <span className={saveIssue ? 'save-dot attention' : 'save-dot'} aria-hidden="true" />
      <span className="save-long">{saveLabel}</span>
      <span className="save-short">{shortSave[saveLabel] ?? saveLabel}</span>
    </span>
  );

  return (
    <>
      <header className="top-bar">
        <div className="top-inner">
          <button className="brand" onClick={() => navigate('setup')}>
            <span className="brand-mark" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>
              연구대회 작업실<small>초등 교원용</small>
              <span className="sr-only"> 처음 화면으로</span>
            </span>
          </button>
          <div className="top-actions">
            {saveStatus('header-save')}
            {/* The single-file copy opens from a disk, where there is nothing to install and no site to show by QR. */}
            {import.meta.env.MODE !== 'portable' && (
              <>
                <button className="button light ys-top" type="button" data-ys-install>
                  📲 <span className="ys-wide">앱 </span>설치
                </button>
                <button className="button light ys-top" type="button" data-qr aria-label="QR 코드로 접속">
                  📱 QR
                </button>
              </>
            )}
            <ProjectMenu
              stats={statsSummary(project.stats, labels)}
              open={projectMenu}
              disabled={!ready}
              title={profile.title}
              lastBackup={lastBackup}
              persisted={persisted}
              project={project}
              projects={projects}
              slot={slot}
              onToggle={() => setProjectMenu(value => !value)}
              onClose={closeProjectMenu}
              onRename={name => setProject(current => ({ ...current, name }))}
              onSwitch={switchProject}
              onCreate={createProject}
              onDuplicate={duplicateProject}
              onBackup={downloadBackup}
              onAllBackup={() => downloadAllBackup()}
              onLockedBackup={() => downloadAllBackup(true)}
              onImport={() => inputFile.current?.click()}
              onDelete={resetProject}
              onQuick={() => setQuickOpen(true)}
            />
            <input type="file" accept="application/json,.json" ref={inputFile} hidden onChange={importBackup} />
          </div>
        </div>
      </header>
      <main className="workspace">
        <ContestBar
          profile={profile}
          projectLabel={
            projects.length > 1 ? (
              <>
                프로젝트 <strong>{projectName(project)}</strong> · {projects.length}개 중 하나
              </>
            ) : undefined
          }
          pickerOpen={pickerOpen}
          disabled={!ready || !!busy}
          saved={allEntries}
          saveStatus={saveStatus('bar-save')}
          onTogglePicker={() => setPickerOpen(value => !value)}
          onSelect={selectProfile}
        />
        <nav className="steps" aria-label="작성 단계">
          {steps.map((item, i) => {
            const locked = !canOpen(item.id);
            const state = stepState(item.id);
            return (
              <button
                key={item.id}
                type="button"
                className={locked ? 'locked' : undefined}
                aria-current={item.id === step ? 'step' : undefined}
                aria-disabled={locked || undefined}
                disabled={!ready}
                title={locked ? '초안을 만든 뒤 열 수 있습니다' : undefined}
                onClick={() => (locked ? openLocked() : navigate(item.id))}
              >
                <span className={`step-number${state === 'done' ? ' done' : ''}`} aria-hidden="true">
                  {state === 'done' ? '✓' : i + 1}
                </span>
                <span>{item.label}</span>
                {state === 'done' && <span className="sr-only"> (완료)</span>}
                {state === 'attention' && (
                  <>
                    <i className="step-dot" aria-hidden="true" />
                    <span className="sr-only"> (반영 필요)</span>
                  </>
                )}
                {locked && <span className="sr-only"> (초안을 만든 뒤 열림)</span>}
              </button>
            );
          })}
        </nav>
        {step !== 'setup' && (
          <div className="intro">
            <h1>{titles[step]}</h1>
          </div>
        )}
        <div className="announcements" aria-live="polite">
          {updateReady && (
            <div className="inline-note update-note">
              새 버전이 배포되었습니다. 새로고침하면 적용되며, 작성 내용은 이 브라우저에 그대로 남습니다.{' '}
              <button type="button" className="text-button" disabled={saveLabel === '저장 중…'} onClick={() => window.location.reload()}>
                새로고침
              </button>
            </div>
          )}
          {saveIssue && (
            <div className="inline-note alert-note">
              {issueText[saveIssue]}{' '}
              <button type="button" className="text-button" onClick={downloadBackup}>
                지금 백업 내려받기
              </button>
            </div>
          )}
          {externalUpdate && (
            <div className="inline-note alert-note">
              다른 탭에서 이 대회의 작업을 저장했습니다.{' '}
              <button type="button" className="text-button" onClick={reloadFromOtherTab}>
                최신 내용 불러오기
              </button>
            </div>
          )}
          {showBackupReminder && (
            <div className="inline-note alert-note backup-reminder">
              <span>
                {lastBackup ? '마지막 백업 후 7일이 지났습니다.' : '아직 백업한 적이 없습니다.'}
                <span className="reminder-long">
                  {' '}
                  이 브라우저는 저장 공간 유지를 약속하지 않았습니다. 아이폰 Safari처럼 오래 쓰지 않은 사이트의 데이터를 지우는 브라우저도
                  있으니 백업을 내려받거나 앱으로 설치해 두세요.
                </span>
              </span>
              <span className="reminder-actions">
                <button type="button" className="text-button" onClick={downloadBackup}>
                  백업 내려받기
                </button>
                <button
                  type="button"
                  className="text-button"
                  aria-label="백업 안내 일주일 동안 닫기"
                  onClick={() => {
                    const now = new Date().toISOString();
                    writePreference(reminderDismissedPreference, now);
                    setReminderClosed(now);
                  }}
                >
                  닫기
                </button>
              </span>
            </div>
          )}
          {ready && step === 'setup' && !guideSeen && !projectProgress(project) && !Object.values(allEntries).some(Boolean) && (
            <div className="inline-note first-guide" id="first-guide">
              <strong>처음 오셨나요?</strong> 위에서 대회를 고르고(요강을 확인한 대회가 앞에 있습니다) 연구 정보를 적거나 ‘예시 불러오기’로
              둘러보세요. 초안 만들기 → 실행·근거 기록 → 점검·출력에서 한글 파일을 내려받는 순서입니다. 작성 내용은 이 브라우저에만 저장되고
              서버로 보내지 않습니다.
              <span className="reminder-actions">
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    writePreference(firstGuidePreference, new Date().toISOString());
                    setGuideSeen(true);
                  }}
                >
                  알겠어요
                </button>
              </span>
            </div>
          )}
          {notice && <div className="inline-note">{notice}</div>}
          {undo && (
            <div className="inline-note">
              선택한 절을 {undo.section.tableEdited && !undo.section.edited ? '자동 표로' : '자동 문안으로'} 되돌렸습니다.{' '}
              <button type="button" className="text-button" onClick={undoRestore}>
                실행 취소
              </button>
            </div>
          )}
          {ready && revisionChanged(project) && !revisionLater && (
            <div className="inline-note alert-note revision-note">
              이 대회의 기준이 갱신되었습니다({profile.revisionNote}).{' '}
              {project.draft ? '지금 초안은 이전 기준의 목차·심사 항목을 따릅니다.' : ''}
              <span className="reminder-actions">
                <button type="button" className="text-button" onClick={applyRevision}>
                  {project.draft ? '새 기준으로 초안 다시 만들기' : '새 기준 적용'}
                </button>
                <button type="button" className="text-button" onClick={() => setRevisionLater(true)}>
                  나중에
                </button>
              </span>
            </div>
          )}
          {step === 'draft' && changes.inputs && (
            <div className="inline-note alert-note">
              기본 정보에 변경 사항이 있습니다.{' '}
              <button type="button" className="text-button" onClick={() => navigate('setup', 'generate-draft')}>
                초안에 반영하러 가기
              </button>
            </div>
          )}
        </div>
        {!ready && (
          <div className="surface" role="status">
            저장한 프로젝트를 확인하고 있습니다…
          </div>
        )}
        <ErrorBoundary key={step} area={steps.find(item => item.id === step)!.label}>
          {ready && step === 'setup' && (
            <div className="setup-layout">
              <ResearchForm
                profile={profile}
                values={project.inputs}
                errors={errors}
                onChange={setInput}
                onSubmit={generate}
                onExample={() => loadExample()}
                onFullExample={() => loadExample(true)}
                onImport={importPlan}
              />
              <SetupGuide profile={profile} />
            </div>
          )}
          {ready && step === 'draft' && project.draft && (
            <>
              {historyOpen && (
                <VersionPanel
                  draft={project.draft}
                  history={project.history}
                  kindNames={labels}
                  onRestore={restoreVersion}
                  onClose={() => setHistoryOpen(false)}
                />
              )}
              <DraftEditor
                profile={profile}
                draft={project.draft}
                historyCount={project.history.length}
                summaryOpen={summaryOpen}
                onSummary={() => {
                  setSummaryOpen(true);
                  setFocusTarget('editor-section');
                }}
                onSummaryEdit={editSummary}
                onHistory={() => {
                  setHistoryOpen(value => !value);
                  setFocusTarget('version-heading');
                }}
                kind={kind}
                sectionId={sectionId}
                onKind={value => {
                  setSummaryOpen(false);
                  setKind(value);
                  setSectionId('');
                }}
                onSelect={setSectionId}
                onEdit={editSection}
                onRevert={restoreSection}
                onConfirmReview={confirmReview}
                onEditTable={editTable}
                onRevertTable={revertTable}
                onTakeReviewTable={takeReviewTable}
                legacy={legacySections(project.draft, profileId)}
                onRenewLegacy={renewLegacy}
                comments={(id: string) => sectionComments(project, kind, id)}
                onResolveComment={resolveComment}
                onConfirmAi={claude.confirm}
                onDiscardAi={claude.discard}
                aiNumbers={claude.numbers}
                onSetup={() => navigate('setup')}
                onEvidence={() => openEvidence(kind === 'report' && sectionId === 'results' ? 'method' : 'practice')}
              />
              <div className="step-actions">
                <button type="button" className="button light" onClick={() => navigate('evidence')}>
                  실행 기록 입력
                </button>
                <button type="button" className="button primary" onClick={() => navigate('export')}>
                  점검·출력으로 이동 <span aria-hidden="true">→</span>
                </button>
              </div>
            </>
          )}
          {ready && step === 'evidence' && (
            <Suspense fallback={stepFallback}>
              <EvidenceForm
                profile={profile}
                evidence={project.evidence}
                classSize={project.inputs.count}
                planned={project.draft ? plannedLessons(project.draft.plan) : []}
                tool={toolId(project.inputs.tool, defaultTool(profileId))}
                hasDraft={hasDraft}
                inputsChanged={changes.inputs}
                pending={changes.evidence}
                saveLabel={saveLabel}
                confirmation={evidenceConfirmation}
                onChange={(evidence: Evidence) => {
                  setEvidenceConfirmation('');
                  setProject(current => ({ ...current, evidence }));
                }}
                onApply={applyEvidence}
                onSetup={() => navigate('setup', 'generate-draft')}
                onSection={id => openSection('report', id)}
                onBackup={downloadBackup}
                project={project}
                onDeadline={day =>
                  setProject(current => {
                    const { deadline: _deadline, ...rest } = current;
                    return day ? { ...rest, deadline: day } : rest;
                  })
                }
              />
            </Suspense>
          )}
          {ready && step === 'export' && project.draft && (
            <Suspense fallback={stepFallback}>
              <ExportPanel
                profile={profile}
                draft={project.draft}
                changes={changes}
                busy={busy}
                lastBackup={formatBackup(lastBackup)}
                findings={findings}
                ignoredCount={ignoredCount}
                onSummaryOpen={() => {
                  setSummaryOpen(true);
                  navigate('draft', 'editor-section');
                }}
                onIgnore={ignoreFinding}
                onResetIgnored={() => setProject(current => ({ ...current, ignoredFindings: [] }))}
                onFinding={openFinding}
                onDownload={download}
                onDocx={kind => download(kind, 'docx')}
                reviews={project.reviews ?? []}
                onReviewRequest={requestReview}
                onPreview={setPreview}
                onBackup={downloadBackup}
                onSetup={() => navigate('setup', 'generate-draft')}
                onEvidence={openEvidence}
                onSection={openSection}
                onShowRules={showRules}
                onRenewLegacy={() => {
                  navigate('draft');
                  void renewLegacy();
                }}
                aiPending={claude.pending}
                aiPanel={claude.panel}
                project={project}
                onChecks={checks => setProject(current => ({ ...current, checks }))}
                onSelfReview={selfReview =>
                  setProject(current => {
                    const { selfReview: _old, ...rest } = current;
                    return selfReview ? { ...rest, selfReview } : rest;
                  })
                }
              />
            </Suspense>
          )}
        </ErrorBoundary>
      </main>
      {claude.dialog}
      {reviewRequest && (
        <Suspense fallback={null}>
          <ReviewMode request={reviewRequest} onDownload={downloadFile} onClose={closeReview} />
        </Suspense>
      )}
      {preview && project.draft && (
        <Suspense fallback={null}>
          <PrintPreview
            profile={profile}
            draft={project.draft}
            kind={preview}
            onClose={closePreview}
            stale={
              exportBlocker(preview, changes) === 'inputs'
                ? '연구 정보를 바꾼 뒤 초안에 반영하지 않았습니다. 지금 보이는 문서는 반영 전 내용입니다.'
                : exportBlocker(preview, changes) === 'evidence'
                  ? '실행 기록을 보고서에 반영하지 않았습니다. 지금 보이는 문서는 반영 전 내용입니다.'
                  : ''
            }
          />
        </Suspense>
      )}
      {dialog}
      {passwordDialog}
      {quickOpen && ready && (
        <QuickRecord
          planned={project.draft ? plannedLessons(project.draft.plan) : []}
          recorded={project.evidence.lessons.map(item => item.planned).filter(Boolean)}
          full={project.evidence.lessons.length >= 40}
          onSave={saveQuick}
          onClose={() => setQuickOpen(false)}
        />
      )}
      <footer>
        <p className="ys-credit">
          © 2026 엽쌤. All rights reserved. · <a href="https://gmlduqzhd123-lab.github.io/YScode/">엽쌤의 다른 앱 보기 →</a>
        </p>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <AccessGate>
    <ErrorBoundary area="연구대회 작업실">
      <App />
    </ErrorBoundary>
  </AccessGate>,
);
registerServiceWorker();
