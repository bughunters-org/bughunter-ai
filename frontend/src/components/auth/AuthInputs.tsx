import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, MailCheck } from 'lucide-react';
import { evaluatePasswordStrength } from '@/services/authService';
import { cn } from '@/utils/format';

export const AuthForm: React.FC<React.FormHTMLAttributes<HTMLFormElement>> = ({
  children,
  className,
  ...props
}) => {
  return (
    <form noValidate className={cn('space-y-4', className)} {...props}>
      {children}
    </form>
  );
};

interface AuthInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
  icon?: React.ReactNode;
}

export const AuthInput: React.FC<AuthInputProps> = ({
  id,
  label,
  error,
  icon,
  className,
  ...props
}) => {
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-[#172522]">
        {label}
      </label>
      <div className="relative mt-1.5">
        {icon && (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#687A76]">
            {icon}
          </span>
        )}
        <input
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            'h-11 w-full rounded-xl border bg-white text-sm text-[#172522] placeholder:text-[#9CB0AC]',
            'transition-colors focus:outline-none focus:ring-2 focus:ring-[#5ED6C1]/40',
            icon ? 'pl-10 pr-3.5' : 'px-3.5',
            error
              ? 'border-[#E45C64] focus:border-[#E45C64]'
              : 'border-[#E5EFEB] hover:border-[#CBEFE6] focus:border-[#5ED6C1]',
            className
          )}
          {...props}
        />
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-[#B4323B]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};

interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
  label: string;
  error?: string;
  rightSlot?: React.ReactNode;
}

export const PasswordInput: React.FC<PasswordInputProps> = ({
  id,
  label,
  error,
  rightSlot,
  className,
  ...props
}) => {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-medium text-[#172522]">
          {label}
        </label>
        {rightSlot}
      </div>
      <div className="relative mt-1.5">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            'h-11 w-full rounded-xl border bg-white pl-3.5 pr-10 text-sm text-[#172522] placeholder:text-[#9CB0AC]',
            'transition-colors focus:outline-none focus:ring-2 focus:ring-[#5ED6C1]/40',
            error
              ? 'border-[#E45C64] focus:border-[#E45C64]'
              : 'border-[#E5EFEB] hover:border-[#CBEFE6] focus:border-[#5ED6C1]',
            className
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#687A76] hover:text-[#172522] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167F70]"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-[#B4323B]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};

export const PasswordStrengthIndicator: React.FC<{ password: string }> = ({ password }) => {
  const strength = evaluatePasswordStrength(password);
  if (!password) return null;

  const barColors = [
    'bg-[#E5EFEB]',
    'bg-[#E45C64]',
    'bg-[#E5A545]',
    'bg-[#5ED6C1]',
    'bg-[#21A67A]',
  ];

  const labelColors = [
    'text-[#687A76]',
    'text-[#B4323B]',
    'text-[#A46716]',
    'text-[#167F70]',
    'text-[#21A67A]',
  ];

  return (
    <div className="space-y-2 rounded-xl border border-[#E5EFEB] bg-[#F6FCFA] p-3">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#687A76]">Password strength</span>
        <span className={cn('font-semibold', labelColors[strength.score])}>{strength.label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={cn(
              'h-1.5 rounded-full transition-colors',
              strength.score >= step ? barColors[strength.score] : 'bg-[#E5EFEB]'
            )}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-1 text-[11px] text-[#687A76]">
        <li className={strength.checks.minLength ? 'text-[#167F70]' : ''}>
          • 8+ characters
        </li>
        <li className={strength.checks.hasUpper ? 'text-[#167F70]' : ''}>
          • Uppercase letter
        </li>
        <li className={strength.checks.hasLower ? 'text-[#167F70]' : ''}>
          • Lowercase letter
        </li>
        <li className={strength.checks.hasNumberOrSymbol ? 'text-[#167F70]' : ''}>
          • Number or symbol
        </li>
      </ul>
    </div>
  );
};

export const FormError: React.FC<{ message?: string | null }> = ({ message }) => {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-[#F6CED1] bg-[#FDF0F1] px-3.5 py-3 text-xs font-medium text-[#B4323B]"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E45C64]" />
      <span>{message}</span>
    </div>
  );
};

export const VerificationNotice: React.FC<{
  variant?: 'verification' | 'success' | 'config';
  title: string;
  description: string;
  children?: React.ReactNode;
}> = ({ variant = 'verification', title, description, children }) => {
  const styles =
    variant === 'config'
      ? 'border-[#F8E0BF] bg-[#FEF6EC] text-[#172522]'
      : 'border-[#BBE9D8] bg-[#F6FCFA] text-[#172522]';

  const Icon =
    variant === 'config' ? AlertCircle : variant === 'success' ? CheckCircle2 : MailCheck;
  const iconColor =
    variant === 'config' ? 'text-[#A46716]' : 'text-[#21A67A]';

  return (
    <div className={cn('rounded-2xl border p-4 space-y-2', styles)}>
      <div className="flex items-start gap-2.5">
        <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', iconColor)} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[#172522]">{title}</p>
          <p className="mt-1 text-xs leading-relaxed text-[#687A76]">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
};
