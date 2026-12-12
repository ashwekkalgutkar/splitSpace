import { forwardRef, useId, type InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly label: string;
  readonly error?: string | undefined;
  readonly mono?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, mono = false, id, className = '', ...rest },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-err`;

  return (
    <div className="khata-field">
      <label className="khata-label" htmlFor={inputId}>
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error !== undefined ? true : undefined}
        aria-describedby={error !== undefined ? errorId : undefined}
        className={`khata-input ${mono ? 'khata-input--mono' : ''} ${className}`.trim()}
        {...rest}
      />
      {error !== undefined ? (
        <p id={errorId} className="khata-error-text" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
});
