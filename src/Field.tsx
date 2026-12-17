import { useId, type ReactNode } from 'react';

type FieldProps = {
  label: string;
  inputId?: string;
  error?: string;
  children: (id: string) => ReactNode;
  wide?: boolean;
  required?: boolean;
};

export function Field({ label, inputId, error, children, wide, required }: FieldProps) {
  const generatedId = useId();
  const id = inputId ?? generatedId;
  return (
    <div className={`field${wide ? ' wide' : ''}`}>
      <label htmlFor={id}>
        {label}
        {required && (
          <span className="required" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children(id)}
      {error && (
        <small id={`${id}-error`} className="error-text">
          {error}
        </small>
      )}
    </div>
  );
}

/** 을/를 after a label that ends in a digit read in Sino-Korean (일, 이, 삼 …). */
export const objectParticle = (label: string) => ('2459'.includes(label.at(-1) ?? '') ? '를' : '을');
export const formatDay = (day: string) => day.replace(/^(\d{4})-(\d{2})-(\d{2})$/, (_, y, m, d) => `${y}. ${Number(m)}. ${Number(d)}.`);
