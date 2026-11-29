import React from 'react';

interface M3IconProps {
  name: string;
  filled?: boolean;
  size?: number;
  className?: string;
}

export const M3Icon: React.FC<M3IconProps> = ({
  name,
  filled = false,
  size = 20,
  className = '',
}) => (
  <span
    aria-hidden="true"
    className={`material-symbols-rounded ${filled ? 'md-icon-filled' : ''} ${className}`}
    style={{ fontSize: `${size}px`, width: `${size}px`, height: `${size}px` }}
  >
    {name}
  </span>
);

interface M3SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}

/**
 * Canonical Google Material Design 3 Switch (52x32dp track, animated 16dp->24dp thumb with check/close glyph)
 */
export const M3Switch: React.FC<M3SwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-8 w-[52px] shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)] disabled:cursor-not-allowed disabled:opacity-40 ${
        checked
          ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary)]'
          : 'border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-highest)]'
      }`}
    >
      <span
        className={`pointer-events-none flex items-center justify-center rounded-full transition-all duration-200 ${
          checked
            ? 'h-6 w-6 translate-x-[22px] bg-[var(--md-sys-color-on-primary)] text-[var(--md-sys-color-on-primary-container)] shadow-xs'
            : 'h-4 w-4 translate-x-[6px] bg-[var(--md-sys-color-outline)] text-[var(--md-sys-color-surface-container-highest)]'
        }`}
      >
        {checked && <M3Icon name="check" size={16} />}
      </span>
    </button>
  );
};

interface M3SegmentedOption<T extends string> {
  id: T;
  label: string;
  icon?: string;
}

interface M3SegmentedButtonProps<T extends string> {
  options: M3SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
}

/**
 * Canonical Google Material Design 3 Segmented Button (40dp height, 1px outline, secondary-container selected state with leading check)
 */
export function M3SegmentedButton<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
}: M3SegmentedButtonProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`inline-flex h-10 overflow-hidden rounded-full border border-[var(--md-sys-color-outline)] bg-[var(--md-sys-color-surface-container-lowest)] ${
        fullWidth ? 'w-full' : ''
      }`}
    >
      {options.map((opt, idx) => {
        const selected = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.id)}
            className={`md-state-layer inline-flex items-center justify-center gap-1.5 px-4 text-xs font-medium whitespace-nowrap shrink-0 focus-visible:outline-none ${
              fullWidth ? 'flex-1' : ''
            } ${idx > 0 ? 'border-l border-[var(--md-sys-color-outline)]' : ''} ${
              selected
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] font-semibold'
                : 'text-[var(--md-sys-color-on-surface)]'
            }`}
          >
            {selected ? (
              <M3Icon name="check" size={16} />
            ) : opt.icon ? (
              <M3Icon name={opt.icon} size={16} />
            ) : null}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface M3SnackbarProps {
  message: string | null;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
}

/**
 * Canonical Google Material Design 3 Snackbar (inverse-surface container, 48dp height, inverse-primary action)
 */
export const M3Snackbar: React.FC<M3SnackbarProps> = ({
  message,
  actionLabel,
  onAction,
  onDismiss,
}) => {
  if (!message) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-50 flex min-h-12 max-w-[92vw] -translate-x-1/2 items-center justify-between gap-4 rounded-[8px] bg-[var(--md-sys-color-inverse-surface)] px-4 py-3 text-[var(--md-sys-color-inverse-on-surface)] md-elevation-3 sm:bottom-6 sm:left-auto sm:right-6 sm:translate-x-0"
    >
      <span className="md-body-medium">{message}</span>
      <div className="flex items-center gap-2 shrink-0">
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="rounded-full px-3 py-1 text-xs font-semibold text-[var(--md-sys-color-inverse-primary)] hover:bg-white/10 whitespace-nowrap"
          >
            {actionLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="关闭提示"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--md-sys-color-inverse-on-surface)]/80 hover:bg-white/10"
        >
          <M3Icon name="close" size={18} />
        </button>
      </div>
    </div>
  );
};
