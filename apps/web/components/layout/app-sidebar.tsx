'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import {
  BookOpen,
  FolderOpen,
  History,
  Home,
  LayoutTemplate,
  LogOut,
  Menu,
  Video,
  X,
} from 'lucide-react';

const destinations = [
  { title: 'Inicio', href: '/', icon: Home },
  { title: 'Proyectos', href: '/projects', icon: FolderOpen },
  { title: 'Biblioteca', href: '/library', icon: LayoutTemplate },
  { title: 'Actividad', href: '/jobs', icon: History },
  { title: 'Documentación', href: '/docs', icon: BookOpen },
] as const;

const libraryRoutes = ['/assets', '/templates', '/components', '/styles', '/brands'];

export function AppSidebar({
  userLabel,
  onSignOut,
  busy,
}: {
  userLabel: string;
  onSignOut: () => void;
  busy: boolean;
}) {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const close = () => {
    if (drawer.current?.open) drawer.current.close();
  };
  const items = (
    <>
      <nav aria-label="Espacio de trabajo" className="flex-1 space-y-1 p-3">
        {destinations.map(({ title, href, icon: Icon }) => {
          const active =
            pathname === href ||
            (href === '/projects' && pathname.startsWith('/designer/')) ||
            (href === '/library' && libraryRoutes.includes(pathname));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              onClick={close}
              className={
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ' +
                (active
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-accent')
              }
            >
              <Icon aria-hidden="true" size={18} />
              {title}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-2 border-t border-border p-4">
        <p className="truncate text-sm text-muted-foreground" title={userLabel}>
          {userLabel}
        </p>
        <button
          type="button"
          className="edit-button"
          onClick={() => {
            close();
            onSignOut();
          }}
          disabled={busy}
        >
          <LogOut aria-hidden="true" size={16} /> Cerrar sesión
        </button>
      </div>
    </>
  );
  return (
    <>
      <aside className="hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-border bg-card md:flex">
        <Link href="/" className="flex items-center gap-2 border-b border-border p-5 font-semibold">
          <Video aria-hidden="true" size={18} /> Video Wizard
        </Link>
        {items}
      </aside>
      <div className="flex shrink-0 items-center gap-3 border-b border-border bg-card px-4 py-2 md:hidden">
        <button
          type="button"
          className="edit-button"
          onClick={() => drawer.current?.showModal()}
          aria-label="Abrir navegación"
        >
          <Menu aria-hidden="true" size={20} />
        </button>
        <Link href="/" className="font-semibold">
          Video Wizard
        </Link>
      </div>
      <dialog
        ref={drawer}
        aria-label="Navegación"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-64 max-w-[85vw] border-r border-border bg-card text-card-foreground backdrop:bg-black/60 md:hidden"
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className="flex min-h-full flex-col">
          <div className="flex justify-end border-b border-border p-3">
            <button
              type="button"
              className="edit-button"
              onClick={close}
              aria-label="Cerrar navegación"
            >
              <X aria-hidden="true" size={20} />
            </button>
          </div>
          {items}
        </div>
      </dialog>
    </>
  );
}
