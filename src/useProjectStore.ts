import { useEffect, useRef, useState } from 'react';
import type { ProfileId } from './competition';
import type { Project } from './research';
import {
  loadProject,
  projectChannelName,
  requestPersistentStorage,
  saveProject,
  StorageConflict,
  storagePersisted,
  type ProjectSaved,
} from './storage';

export type SaveIssue = '' | 'unavailable' | 'conflict' | 'failed';

/**
 * Loads one contest's project from IndexedDB, saves every change in order, and tells other tabs
 * about each save so a stale tab can reload instead of silently diverging.
 */
export function useProjectStore(profileId: ProfileId, slot: string, initial: Project) {
  const [project, setProject] = useState<Project>(initial);
  const [ready, setReady] = useState(false);
  const [saveLabel, setSaveLabel] = useState('저장 확인 중');
  const [saveIssue, setSaveIssue] = useState<SaveIssue>('');
  const [externalUpdate, setExternalUpdate] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const revision = useRef(0);
  const loaded = useRef<Project>(initial);
  const latestQueued = useRef<Project>(initial);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const blocked = useRef(false);
  const persistenceAsked = useRef(false);
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    let active = true;
    loadProject(profileId, slot)
      .then(snapshot => {
        if (!active) return;
        if (snapshot) {
          revision.current = snapshot.revision;
          loaded.current = snapshot.project;
          latestQueued.current = snapshot.project;
          setProject(snapshot.project);
        }
        setSaveLabel(snapshot ? '저장됨' : '이 브라우저에 저장');
      })
      .catch(() => {
        if (!active) return;
        blocked.current = true;
        setSaveLabel('백업 필요');
        setSaveIssue('unavailable');
      })
      .finally(() => {
        if (active) setReady(true);
      });
    storagePersisted().then(value => {
      if (active) setPersisted(value);
    });
    return () => {
      active = false;
    };
  }, [profileId, slot]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const current = new BroadcastChannel(projectChannelName);
    channel.current = current;
    current.onmessage = (event: MessageEvent<ProjectSaved>) => {
      const message = event.data;
      if (message?.type === 'saved' && message.profileId === profileId && message.slot === slot && message.revision > revision.current)
        setExternalUpdate(true);
    };
    return () => {
      current.close();
      channel.current = null;
    };
  }, [profileId, slot]);

  useEffect(() => {
    if (!ready || project === loaded.current || blocked.current) return;
    latestQueued.current = project;
    setSaveLabel('저장 중…');
    queue.current = queue.current.then(async () => {
      if (blocked.current) return;
      try {
        revision.current = await saveProject(project, revision.current, slot);
        loaded.current = project;
        if (latestQueued.current === project) setSaveLabel('저장됨');
        setSaveIssue('');
        channel.current?.postMessage({ type: 'saved', profileId, slot, revision: revision.current } satisfies ProjectSaved);
        if (!persistenceAsked.current) {
          persistenceAsked.current = true;
          const granted = await requestPersistentStorage();
          setPersisted(granted);
        }
      } catch (error) {
        // Keep the editable copy available for backup after a conflict or quota error.
        blocked.current = true;
        setSaveLabel('백업 필요');
        setSaveIssue(error instanceof StorageConflict ? 'conflict' : 'failed');
        if (error instanceof StorageConflict) setExternalUpdate(true);
      }
    });
  }, [project, ready, profileId, slot]);

  /** Replaces this tab's copy with the latest saved project, e.g. after another tab saved. */
  async function reloadSaved() {
    const snapshot = await loadProject(profileId, slot);
    revision.current = snapshot?.revision ?? 0;
    const next = snapshot?.project ?? initial;
    loaded.current = next;
    latestQueued.current = next;
    blocked.current = false;
    setProject(next);
    setSaveIssue('');
    setSaveLabel(snapshot ? '저장됨' : '이 브라우저에 저장');
    setExternalUpdate(false);
    return next;
  }

  /** True while this tab holds edits the browser storage does not have yet. */
  const hasUnsaved = () => project !== loaded.current;

  /** Waits for queued saves, e.g. before switching to another project. */
  const flush = () => queue.current;

  /** Stops saving this project, e.g. right before its record is deleted. */
  const stop = () => {
    blocked.current = true;
  };

  return { project, setProject, ready, saveLabel, saveIssue, externalUpdate, persisted, reloadSaved, hasUnsaved, flush, stop };
}
