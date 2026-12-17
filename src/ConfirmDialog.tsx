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

export type PasswordRequest = { title: string; message: string; confirmLabel: string; repeat: boolean; minLength: number };

/** Asks for a password: twice when locking a file, once when opening one. */
function PasswordDialog({ request, onClose }: { request: PasswordRequest | null; onClose: (password: string | null) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (request && !dialog.open) {
      setPassword('');
      setAgain('');
      setError('');
      dialog.showModal();
    }
    if (!request && dialog.open) dialog.close();
  }, [request]);
  const close = (value: string | null) => {
    setPassword('');
    setAgain('');
    onClose(value);
  };
  return (
    <dialog
      ref={ref}
      className="confirm-dialog password-dialog"
      aria-labelledby="password-title"
      aria-describedby="password-message"
      onCancel={event => {
        event.preventDefault();
        close(null);
      }}
    >
      {request && (
        <form
          method="dialog"
          onSubmit={event => {
            event.preventDefault();
            if (password.length < request.minLength) return setError(`비밀번호는 ${request.minLength}자 이상이어야 합니다.`);
            if (request.repeat && password !== again) return setError('두 비밀번호가 다릅니다.');
            close(password);
          }}
        >
          <h2 id="password-title">{request.title}</h2>
          <p id="password-message" className="confirm-message">
            {request.message}
          </p>
          <label htmlFor="backup-password">비밀번호</label>
          <input
            id="backup-password"
            type="password"
            autoComplete={request.repeat ? 'new-password' : 'current-password'}
            autoFocus
            value={password}
            onChange={event => {
              setPassword(event.target.value);
              setError('');
            }}
          />
          {request.repeat && (
            <>
              <label htmlFor="backup-password-again">비밀번호 확인</label>
              <input
                id="backup-password-again"
                type="password"
                autoComplete="new-password"
                value={again}
                onChange={event => {
                  setAgain(event.target.value);
                  setError('');
                }}
              />
            </>
          )}
          <p role="alert" className="field-error">
            {error}
          </p>
          <div className="dialog-actions">
            <button type="button" className="button light" onClick={() => close(null)}>
              취소
            </button>
            <button type="submit" className="button primary">
              {request.confirmLabel}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

/** Promise-based password dialog; resolves to null when the teacher cancels. */
export function usePassword() {
  const [request, setRequest] = useState<PasswordRequest | null>(null);
  const resolver = useRef<(value: string | null) => void>(() => {});
  const askPassword = (next: PasswordRequest) =>
    new Promise<string | null>(resolve => {
      resolver.current = resolve;
      setRequest(next);
    });
  // Mounted only while asking, so the page holds no extra dialog element otherwise.
  const passwordDialog = request && (
    <PasswordDialog
      request={request}
      onClose={value => {
        setRequest(null);
        resolver.current(value);
      }}
    />
  );
  return { askPassword, passwordDialog };
}
