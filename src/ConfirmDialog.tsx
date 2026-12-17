import { useEffect, useRef, useState } from 'react';

export type ConfirmRequest = { title: string; message?: string; confirmLabel: string; cancelLabel?: string; danger?: boolean };

export function ConfirmDialog({ request, onClose }: { request: ConfirmRequest | null; onClose: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (request && !dialog.open) dialog.showModal();
    if (!request && dialog.open) dialog.close();
  }, [request]);
  return (
    <dialog
      ref={ref}
      className="confirm-dialog"
      aria-labelledby="confirm-title"
      aria-describedby={request?.message ? 'confirm-message' : undefined}
      onCancel={event => {
        event.preventDefault();
        onClose(false);
      }}
    >
      {request && (
        <form
          method="dialog"
          onSubmit={event => {
            event.preventDefault();
            onClose(true);
          }}
        >
          <h2 id="confirm-title">{request.title}</h2>
          {request.message && (
            <p id="confirm-message" className="confirm-message">
              {request.message}
            </p>
          )}
          <div className="dialog-actions">
            <button type="button" className="button light" autoFocus onClick={() => onClose(false)}>
              {request.cancelLabel ?? '취소'}
            </button>
            <button type="submit" className={`button ${request.danger ? 'danger' : 'primary'}`}>
              {request.confirmLabel}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

/** Promise-based confirm dialog shared by every destructive action. */
export function useConfirm() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const resolver = useRef<(ok: boolean) => void>(() => {});
  const ask = (next: ConfirmRequest) =>
    new Promise<boolean>(resolve => {
      resolver.current = resolve;
      setRequest(next);
    });
  const dialog = (
    <ConfirmDialog
      request={request}
      onClose={ok => {
        setRequest(null);
        resolver.current(ok);
      }}
    />
  );
  return { ask, dialog };
}
