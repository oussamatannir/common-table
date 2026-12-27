import type { ButtonHTMLAttributes, Ref } from 'react';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** press = yolk, the one thing to press on a screen. */
  variant?: 'press' | 'quiet' | 'plain';
  small?: boolean;
  ref?: Ref<HTMLButtonElement>;
};

export function Button({ variant = 'quiet', small, className = '', type = 'button', ...rest }: Props) {
  return <button type={type} className={`btn btn-${variant}${small ? ' btn-small' : ''} ${className}`} {...rest} />;
}
