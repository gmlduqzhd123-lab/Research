import { useState, type FormEvent, type ReactNode } from 'react';
import { readPreference, writePreference } from './preferences';
import { accessHash, accessKey, accessPreference } from './access';

/** The gate keeps casual visitors out; see access.ts for what it does not protect. */
export const isUnlocked = () => readPreference(accessPreference) === accessKey;

export function AccessGate({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(isUnlocked);
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  if (open) return <>{children}</>;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (accessHash(value.trim()) !== accessKey) {
      setError('비밀번호가 맞지 않습니다. 비밀번호는 엽쌤에게 문의하세요.');
      setValue('');
      return;
    }
    // This browser stays open afterwards, so the teacher is not asked on every visit.
    writePreference(accessPreference, accessKey);
    setOpen(true);
  };
  return (
    <main className="access-gate">
      <form className="surface access-card" onSubmit={submit} noValidate>
        <h1>연구대회 작업실</h1>
        <p>비밀번호를 입력해야 사용할 수 있습니다.</p>
        <p className="access-contact">비밀번호는 엽쌤에게 문의하세요.</p>
        <label htmlFor="access-password">비밀번호</label>
        <input
          id="access-password"
          type="password"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoFocus
          maxLength={40}
          value={value}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'access-error' : undefined}
          onChange={event => {
            setValue(event.target.value);
            setError('');
          }}
        />
        {error && (
          <p className="access-error" id="access-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="button primary">
          들어가기
        </button>
      </form>
    </main>
  );
}
