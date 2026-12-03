import type { ReactNode } from 'react';
import '../cabina-collections.css';

export function CollectionHeading({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="cb-collection-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="cb-collection-actions">{children}</div>}
    </header>
  );
}
