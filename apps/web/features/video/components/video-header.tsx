import type { ReactNode } from 'react';
import '../cabina-production.css';

export function VideoHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="production-head">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="production-actions">{children}</div>}
    </header>
  );
}
