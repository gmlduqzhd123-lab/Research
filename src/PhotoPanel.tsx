import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from 'react';
import { assignPhotos, exportablePhotos, figureLimit, photoLimit, pixelate, type Box } from './photos';
import { canvasJpeg, getPhotos, photoUrls, processPhoto, putPhoto } from './photoStore';
import { faceDetectionAvailable, findFaces } from './faces';
import { newId, type Evidence, type Lesson, type Photo } from './research';
import { Field, formatDay } from './Field';

const lessonName = (lesson: Lesson, index: number) =>
  `기록 ${index + 1}${lesson.planned ? ` · ${lesson.planned}` : ''}${lesson.date ? ` · ${formatDay(lesson.date)}` : ''}`;

/** Object URLs of the stored photos, made again when a photo is saved after covering faces. */
function usePhotoUrls(photos: readonly Photo[]) {
  const key = photos.map(photo => `${photo.id}:${photo.masked}`).join('|');
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    let made: Map<string, string> | null = null;
    let cancelled = false;
    const ids = key ? key.split('|').map(item => item.split(':')[0]) : [];
    photoUrls(ids)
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
  }, [key]);
  return urls;
}

/**
 * Classroom photos: added in bulk, linked to lesson records by the day they were taken, covered where
 * a student could be recognised, and checked one by one before the report shows them.
 */
export function PhotoPanel({
  evidence,
  planned,
  onChange,
  onRemove,
}: {
  evidence: Evidence;
  planned: readonly string[];
  onChange: (evidence: Evidence) => void;
  onRemove: (index: number) => void;
}) {
  const photos = evidence.photos ?? [];
  const urls = usePhotoUrls(photos);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState<Photo | null>(null);
  const shown = exportablePhotos(evidence).length;
  const unchecked = photos.filter(photo => !photo.checked).length;
  const update = (id: string, patch: Partial<Photo>) =>
    onChange({ ...evidence, photos: photos.map(photo => (photo.id === id ? { ...photo, ...patch } : photo)) });

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    if (!files.length) return;
    const room = photoLimit - photos.length;
    setBusy(true);
    setMessage(`사진 ${Math.min(files.length, room)}장을 줄여 저장하는 중입니다…`);
    const added: Photo[] = [];
    const failed: string[] = [];
    for (const file of files.slice(0, room)) {
      try {
        const processed = await processPhoto(file);
        const id = newId();
        await putPhoto(id, processed.blob);
        added.push({
          id,
          lessonId: '',
          caption: '',
          takenAt: processed.takenAt,
          width: processed.width,
          height: processed.height,
          masked: 0,
          checked: false,
        });
      } catch (error) {
        failed.push(error instanceof Error ? error.message : file.name);
      }
    }
    const linked = assignPhotos(evidence.lessons, added, planned, newId);
    onChange({ ...evidence, lessons: linked.lessons, photos: [...photos, ...linked.photos] });
    const joined = linked.photos.filter(photo => photo.lessonId).length;
    setMessage(
      [
        added.length ? `사진 ${added.length}장을 저장했습니다(위치·기기 정보는 지우고 긴 변 1280px로 줄임).` : '',
        added.length ? `찍은 날짜로 ${joined}장을 실행 기록에 연결했습니다.` : '',
        linked.created ? `날짜가 맞는 기록이 없어 새 실행 기록 ${linked.created}건을 만들었습니다. 수업 활동과 관찰을 채워 주세요.` : '',
        added.length > joined ? `날짜를 알 수 없는 ${added.length - joined}장은 기록을 직접 골라 주세요.` : '',
        files.length > room ? `한 프로젝트에 사진은 ${photoLimit}장까지 둘 수 있어 ${files.length - room}장은 넣지 않았습니다.` : '',
        failed.length ? `열지 못한 사진: ${failed.join(' / ')}` : '',
      ]
        .filter(Boolean)
        .join(' '),
    );
    setBusy(false);
  }

  return (
    <section className="surface" aria-labelledby="photo-heading">
      <div className="card-heading">
        <div>
          <h2 id="photo-heading" tabIndex={-1}>
            수업 사진
          </h2>
          <p>
            여러 장을 한 번에 고르면 찍은 날짜로 실행 기록에 묶습니다. 사진은 이 브라우저에만 저장되고, 위치·기기 정보는 지운 뒤 줄여서
            보관합니다. 확인한 사진은 보고서 ‘실제 수업 운영’ 뒤에 그림 번호와 설명을 달아 넣습니다(최대 {figureLimit}장).
          </p>
        </div>
        <button
          type="button"
          id="add-photos"
          className="button light"
          disabled={busy || photos.length >= photoLimit}
          onClick={() => input.current?.click()}
        >
          + 사진 추가
        </button>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={addPhotos}
          aria-label="수업 사진 파일"
        />
      </div>
      <label className="check-field">
        <input
          type="checkbox"
          id="photo-consent"
          checked={Boolean(evidence.photoConsent)}
          onChange={e => onChange({ ...evidence, photoConsent: e.target.checked })}
        />{' '}
        사진에 나온 학생과 보호자의 초상권·사진 사용 동의를 학교 절차에 따라 받았습니다. 확인 전에는 보고서에 사진을 넣지 않습니다.
      </label>
      <p className="inline-note" role="status" id="photo-status">
        {photos.length
          ? `보고서에 넣을 사진 ${shown}장${unchecked ? ` · 확인이 필요한 사진 ${unchecked}장` : ''}${!evidence.photoConsent ? ' · 초상권 동의 확인 전' : ''}`
          : '등록한 사진이 없습니다. 학생 얼굴이 나온 사진은 ‘얼굴 가리기’로 가린 뒤 보고서에 넣을 수 있습니다.'}
      </p>
      <p className="field-note photo-message" role="status" id="photo-message">
        {message}
      </p>
      {photos.length > 0 && (
        <ul className="photo-grid">
          {photos.map((photo, index) => {
            const linked = evidence.lessons.some(lesson => lesson.id === photo.lessonId);
            return (
              <li key={photo.id} className="photo-card">
                <div className="photo-thumb">
                  {urls.get(photo.id) ? (
                    <img src={urls.get(photo.id)} alt={`사진 ${index + 1}${photo.caption ? `: ${photo.caption}` : ''}`} />
                  ) : (
                    <span>사진 파일 없음</span>
                  )}
                </div>
                <div className="lesson-head">
                  <strong>사진 {index + 1}</strong>
                  <span className="photo-tags">
                    {photo.masked > 0 && <span className="ok-chip">가린 곳 {photo.masked}</span>}
                    {photo.checked ? <span className="ok-chip">확인함</span> : <span className="warn-chip">확인 필요</span>}
                  </span>
                </div>
                <p className="field-note">{photo.takenAt ? `찍은 날 ${formatDay(photo.takenAt)}` : '찍은 날짜 정보 없음'}</p>
                <Field label="실행 기록" inputId={`photo-${index}-lesson`}>
                  {id => (
                    <select id={id} value={linked ? photo.lessonId : ''} onChange={e => update(photo.id, { lessonId: e.target.value })}>
                      <option value="">기록 선택 안 함</option>
                      {evidence.lessons.map((lesson, i) => (
                        <option key={lesson.id} value={lesson.id}>
                          {lessonName(lesson, i)}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="사진 설명" inputId={`photo-${index}-caption`}>
                  {id => (
                    <input
                      id={id}
                      maxLength={120}
                      value={photo.caption}
                      placeholder="예: 모둠별로 증거 카드를 고르는 장면"
                      onChange={e => update(photo.id, { caption: e.target.value })}
                    />
                  )}
                </Field>
                <label className="check-field">
                  <input
                    type="checkbox"
                    id={`photo-${index}-checked`}
                    checked={photo.checked}
                    onChange={e => update(photo.id, { checked: e.target.checked })}
                  />{' '}
                  학생을 알아볼 수 있는 얼굴·이름표·학교명이 보이지 않음을 확인했습니다.
                </label>
                <div className="photo-actions">
                  <button type="button" className="button light" id={`photo-${index}-mask`} onClick={() => setEditing(photo)}>
                    얼굴 가리기
                  </button>
                  <button type="button" className="text-button" aria-label={`사진 ${index + 1} 삭제`} onClick={() => onRemove(index)}>
                    삭제
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <PhotoEditor
          photo={editing}
          onClose={() => {
            const id = editing.id;
            setEditing(null);
            requestAnimationFrame(() => document.getElementById(`photo-${photos.findIndex(photo => photo.id === id)}-mask`)?.focus());
          }}
          onSave={async (blob, covered) => {
            await putPhoto(editing.id, blob);
            // Covering changes the photo, so the teacher checks it again.
            update(editing.id, { masked: editing.masked + covered, checked: false });
            setMessage(
              `사진 ${photos.findIndex(photo => photo.id === editing.id) + 1}의 ${covered}곳을 가려 저장했습니다. 남은 얼굴·이름표가 없는지 보고 ‘확인’에 표시해 주세요.`,
            );
          }}
        />
      )}
    </section>
  );
}

const step = 0.02;

/**
 * Covers faces and name tags with a coarse mosaic. Areas come from the face finder, from dragging on
 * the photo, or from ‘영역 추가’ moved with the arrow keys. The mosaic is saved into the photo itself.
 */
function PhotoEditor({
  photo,
  onSave,
  onClose,
}: {
  photo: Photo;
  onSave: (blob: Blob, covered: number) => Promise<void>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const work = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [selected, setSelected] = useState(-1);
  const [covered, setCovered] = useState(0);
  const [status, setStatus] = useState('사진을 여는 중입니다…');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
    let cancelled = false;
    getPhotos([photo.id])
      .then(async found => {
        const blob = found.get(photo.id);
        if (!blob) throw new Error('missing');
        const bitmap = await createImageBitmap(blob);
        if (cancelled) return;
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
        bitmap.close();
        work.current = canvas;
        setLoaded(true);
        setStatus(
          faceDetectionAvailable
            ? '‘얼굴 자동 찾기’를 누르거나, 가릴 곳을 사진 위에서 끌어 지정하세요.'
            : '가릴 곳을 사진 위에서 끌어 지정하세요. 오프라인 파일에서는 얼굴 자동 찾기를 쓸 수 없습니다.',
        );
      })
      .catch(() => setStatus('사진 파일을 찾지 못했습니다. 사진을 지우고 다시 추가해 주세요.'));
    return () => {
      cancelled = true;
    };
  }, [photo.id]);

  useEffect(() => {
    const canvas = view.current,
      source = work.current;
    if (!canvas || !source || !loaded) return;
    canvas.width = source.width;
    canvas.height = source.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(source, 0, 0);
    const line = Math.max(2, Math.round(source.width / 300));
    boxes.forEach((box, index) => {
      context.fillStyle = index === selected ? '#d6303066' : '#d6303033';
      context.fillRect(box.x, box.y, box.w, box.h);
      context.lineWidth = line;
      context.strokeStyle = index === selected ? '#ffffff' : '#d63030';
      context.strokeRect(box.x, box.y, box.w, box.h);
    });
  }, [boxes, selected, loaded, covered]);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * event.currentTarget.width) / rect.width,
      y: ((event.clientY - rect.top) * event.currentTarget.height) / rect.height,
    };
  };
  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!loaded) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = point(event);
  };
  const up = (event: PointerEvent<HTMLCanvasElement>) => {
    const start = drag.current;
    drag.current = null;
    if (!start) return;
    const end = point(event);
    const box = { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) };
    if (box.w < 8 || box.h < 8) return;
    setBoxes(current => [...current, box]);
    setSelected(boxes.length);
    setStatus(`영역 ${boxes.length + 1}을 지정했습니다. 더 지정하거나 ‘지정한 곳 가리기’를 누르세요.`);
  };
  const addCentered = () => {
    const source = work.current;
    if (!source) return;
    const side = Math.round(Math.min(source.width, source.height) * 0.2);
    setBoxes(current => [
      ...current,
      { x: Math.round((source.width - side) / 2), y: Math.round((source.height - side) / 2), w: side, h: side },
    ]);
    setSelected(boxes.length);
    setStatus(`영역 ${boxes.length + 1}을 가운데에 놓았습니다. 사진을 선택한 채 방향키로 옮기고, Shift와 방향키로 크기를 바꿉니다.`);
    view.current?.focus();
  };
  const keys = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const source = work.current;
    if (!source || selected < 0 || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const dx = Math.round(source.width * step),
      dy = Math.round(source.height * step);
    const sign = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    setBoxes(current =>
      current.map((box, index) => {
        if (index !== selected) return box;
        const next = event.shiftKey
          ? { ...box, w: horizontal ? Math.max(8, box.w + sign * dx) : box.w, h: horizontal ? box.h : Math.max(8, box.h + sign * dy) }
          : { ...box, x: horizontal ? box.x + sign * dx : box.x, y: horizontal ? box.y : box.y + sign * dy };
        return { ...next, x: Math.min(Math.max(0, next.x), source.width - 8), y: Math.min(Math.max(0, next.y), source.height - 8) };
      }),
    );
  };
  async function detect() {
    const source = work.current;
    if (!source) return;
    setBusy(true);
    setStatus('얼굴을 찾는 중입니다. 처음 한 번은 얼굴 찾기 프로그램(약 15MB)을 내려받습니다…');
    try {
      const found = await findFaces(source);
      setBoxes(current => [...current, ...found]);
      setStatus(
        found.length
          ? `얼굴로 보이는 곳 ${found.length}곳을 표시했습니다. 옆모습·작은 얼굴·이름표는 놓칠 수 있으니 사진을 보고 빠진 곳을 끌어 추가하세요.`
          : '자동으로 찾은 얼굴이 없습니다. 얼굴이 보이면 사진 위에서 끌어 직접 지정하세요.',
      );
    } catch {
      setStatus('얼굴 찾기 프로그램을 불러오지 못했습니다. 인터넷 연결을 확인하거나, 사진 위에서 끌어 직접 지정하세요.');
    } finally {
      setBusy(false);
    }
  }
  const apply = () => {
    const source = work.current;
    if (!source || !boxes.length) return;
    const context = source.getContext('2d')!;
    const image = context.getImageData(0, 0, source.width, source.height);
    for (const box of boxes) pixelate(image.data, source.width, source.height, box);
    context.putImageData(image, 0, 0);
    setCovered(value => value + boxes.length);
    setStatus(`${boxes.length}곳을 모자이크로 가렸습니다. 남은 곳이 없으면 ‘저장’을 누르세요.`);
    setBoxes([]);
    setSelected(-1);
  };
  async function save() {
    const source = work.current;
    if (!source || !covered) return;
    setBusy(true);
    try {
      await onSave(await canvasJpeg(source), covered);
      dialog.current?.close();
      onClose();
    } catch {
      setStatus('사진을 저장하지 못했습니다. 다시 시도해 주세요.');
      setBusy(false);
    }
  }
  const close = () => {
    dialog.current?.close();
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      className="photo-editor"
      aria-labelledby="photo-editor-title"
      onCancel={event => {
        event.preventDefault();
        close();
      }}
    >
      <h2 id="photo-editor-title">얼굴·이름표 가리기</h2>
      <p className="field-note" role="status" id="photo-editor-status">
        {status}
      </p>
      <div className="photo-stage">
        <canvas
          ref={view}
          tabIndex={0}
          aria-label="가릴 곳을 표시하는 사진. 끌어서 영역을 지정하거나, 영역을 고른 뒤 방향키로 옮깁니다."
          aria-describedby="photo-editor-status"
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onKeyDown={keys}
        />
      </div>
      {boxes.length > 0 && (
        <ul className="mask-list" aria-label="지정한 영역">
          {boxes.map((_, index) => (
            <li key={index}>
              <button
                type="button"
                className={`text-button${index === selected ? ' selected' : ''}`}
                aria-pressed={index === selected}
                onClick={() => {
                  setSelected(index);
                  view.current?.focus();
                }}
              >
                영역 {index + 1}
              </button>
              <button
                type="button"
                className="text-button"
                aria-label={`영역 ${index + 1} 빼기`}
                onClick={() => {
                  setBoxes(current => current.filter((__, i) => i !== index));
                  setSelected(-1);
                }}
              >
                빼기
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="dialog-actions photo-editor-actions">
        {faceDetectionAvailable && (
          <button type="button" className="button light" id="find-faces" disabled={!loaded || busy} onClick={detect}>
            얼굴 자동 찾기
          </button>
        )}
        <button type="button" className="button light" id="add-mask" disabled={!loaded || busy} onClick={addCentered}>
          영역 추가
        </button>
        <button type="button" className="button primary" id="apply-mask" disabled={!boxes.length || busy} onClick={apply}>
          지정한 곳 가리기
        </button>
        <button type="button" className="button primary" id="save-mask" disabled={!covered || busy} onClick={save}>
          저장
        </button>
        <button type="button" className="button light" onClick={close}>
          취소
        </button>
      </div>
    </dialog>
  );
}
