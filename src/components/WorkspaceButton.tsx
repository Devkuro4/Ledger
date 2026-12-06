import type { ButtonHTMLAttributes } from 'react';

/** Shared control for workspace navigation and redesigned tools. */
export function WorkspaceButton({ className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`workspace-button ${className}`} {...props} />;
}
