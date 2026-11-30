'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DraftRecovery, type LocalDraft } from '@/features/studio-designer/lib/draft-recovery';
import { readBatch } from '@/features/studio-shorts/lib/batch-draft';

export function WorkspaceDrafts({ ownerId }: { ownerId: string }) {
  const [drafts, setDrafts] = useState<LocalDraft[]>([]);
  const [shorts, setShorts] = useState<string>();
  useEffect(() => {
    const hydration = window.setTimeout(() => {
      try {
        setShorts(readBatch(ownerId)?.asset.name);
        const prefix = 'studio:draft:v1:' + encodeURIComponent(ownerId) + ':';
        const projects = new Set<string>();
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key?.startsWith(prefix)) continue;
          const id = key.slice(prefix.length).split(':')[0];
          if (id) projects.add(id);
        }
        setDrafts(
          [...projects]
            .flatMap((id) =>
              new DraftRecovery(localStorage, ownerId, decodeURIComponent(id), '')
                .list()
                .slice(0, 1)
            )
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, 5)
        );
      } catch {
        // Local storage may be unavailable in this browser.
      }
    }, 0);
    return () => window.clearTimeout(hydration);
  }, [ownerId]);
  if (!drafts.length && !shorts) return null;
  return (
    <section aria-labelledby="draft-title">
      <h2 id="draft-title" className="mb-3 text-xl font-semibold">
        Borradores de este navegador
      </h2>
      <ul className="space-y-2">
        {shorts && (
          <li>
            <Link className="edit-button" href="/shorts">
              Continuar shorts · {shorts}
            </Link>
          </li>
        )}
        {drafts.map(({ draft }) => (
          <li key={draft.id}>
            <Link className="edit-button" href={'/designer/' + encodeURIComponent(draft.id)}>
              Recuperar borrador · {draft.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
