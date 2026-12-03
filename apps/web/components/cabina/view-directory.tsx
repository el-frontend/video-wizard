'use client';

import { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

export type DirectoryGroup = {
  title: string;
  links: { label: string; href: string; note?: string }[];
};
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es');

export function ViewDirectory({ groups }: { groups: DirectoryGroup[] }) {
  const [query, setQuery] = useState('');
  const filter = normalize(query.trim());
  const matches = groups
    .map((group) => ({
      ...group,
      links: group.links.filter((link) =>
        normalize(group.title + ' ' + link.label).includes(filter)
      ),
    }))
    .filter((group) => group.links.length);
  return (
    <>
      <div className="cb-filters">
        <label className="cb-field">
          Encontrar una vista
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Por ejemplo, subtítulos"
          />
        </label>
      </div>
      {matches.length ? (
        <div className="cb-map-grid">
          {matches.map((group) => (
            <section key={group.title} className="cb-map-group">
              <h2>{group.title}</h2>
              <ul>
                {group.links.map(({ href, label, note }) => (
                  <li key={label}>
                    <Link href={href} className="cb-directory-row">
                      <span>
                        {label}
                        {note && <small>{note}</small>}
                      </span>
                      <ArrowUpRight size={15} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className="cb-empty-shelf" role="status">
          Ninguna vista coincide con la búsqueda.
        </p>
      )}
    </>
  );
}
