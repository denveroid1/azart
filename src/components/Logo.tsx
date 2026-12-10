import type { KeyboardEvent } from 'react';

type LogoProps = {
  variant: 'full' | 'compact';
  subtitle?: string;
  className?: string;
  onClick?: () => void;
  title?: string;
};

export default function Logo({
  variant,
  subtitle,
  className = '',
  onClick,
  title,
}: LogoProps) {
  const isCompact = variant === 'compact';
  const rootClassName = [
    isCompact ? 'brandLogo brandLogo--compact' : 'logoBlock',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onClick || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    onClick();
  };

  return (
    <div
      className={rootClassName}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      title={title}
      aria-label={title}
      onKeyDown={handleKeyDown}
      onClick={onClick}
    >
      <div className="logo">
        <span className="az">AZ</span>
        <span className="art">art</span>
      </div>
      {!isCompact && (
        <div className="logoSub">
          <span className="logoName">ANNA ZUBAR</span>
          {subtitle && <span className="logoTag">{subtitle}</span>}
        </div>
      )}
    </div>
  );
}
