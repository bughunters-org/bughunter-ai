import React from 'react';
import { cn } from '@/utils/format';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  size?: 'sm' | 'md' | 'lg';
  pill?: boolean;
  loading?: boolean;
}

const SIZE_STYLES = {
  sm: 'px-3.5 py-2 text-[13px] gap-1.5',
  md: 'px-5 py-2.5 text-sm gap-2',
  lg: 'px-7 py-3.5 text-[15px] gap-2.5',
};

export const PrimaryButton: React.FC<ButtonProps> = ({
  children,
  className,
  size = 'md',
  pill = true,
  loading = false,
  disabled,
  ...props
}) => {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-semibold text-[#172522] bg-[#5ED6C1] hover:bg-[#4ec8b3] active:bg-[#3ebaa5]',
        'shadow-[0_4px_14px_rgba(94,214,193,0.28)] hover:shadow-[0_6px_20px_rgba(94,214,193,0.38)]',
        'transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#167F70] focus-visible:ring-offset-2',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none',
        pill ? 'rounded-full' : 'rounded-xl',
        SIZE_STYLES[size],
        className
      )}
      {...props}
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#172522]/30 border-t-[#172522]" />
      )}
      {children}
    </button>
  );
};

export const SecondaryButton: React.FC<ButtonProps> = ({
  children,
  className,
  size = 'md',
  pill = true,
  loading = false,
  disabled,
  ...props
}) => {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-medium text-[#172522] bg-white border border-[#E5EFEB]',
        'hover:bg-[#F6FCFA] hover:border-[#A7E9DC] active:bg-[#DDF8F1]/50',
        'shadow-[0_1px_2px_rgba(23,37,34,0.04)] transition-all duration-200',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5ED6C1] focus-visible:ring-offset-2',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        pill ? 'rounded-full' : 'rounded-xl',
        SIZE_STYLES[size],
        className
      )}
      {...props}
    >
      {loading && (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#687A76]/30 border-t-[#172522]" />
      )}
      {children}
    </button>
  );
};

export const DestructiveButton: React.FC<ButtonProps> = ({
  children,
  className,
  size = 'md',
  pill = false,
  loading = false,
  disabled,
  ...props
}) => {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-medium text-[#B83740] bg-[#FDF2F3] border border-[#F8D3D6]',
        'hover:bg-[#FCE6E8] hover:border-[#E45C64] active:bg-[#F9D5D8]',
        'transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E45C64] focus-visible:ring-offset-2',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        pill ? 'rounded-full' : 'rounded-xl',
        SIZE_STYLES[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};
