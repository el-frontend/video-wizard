import type { ReactNode } from 'react';
import { CabinaBrand } from './cabina-brand';
import { CabinaSleeve } from './cabina-sleeve';

export function AccessFrame({ children }: { children: ReactNode }) {
  return (
    <div className="cb-access">
      <header className="cb-top">
        <div className="cb-bar">
          <CabinaBrand />
        </div>
      </header>
      <main className="cb-access-body">
        <div className="cb-access-art">
          <CabinaSleeve
            title="Ruido lunar"
            variant="coral"
            priority
            caption="Cortometraje de archivo"
            credit="Archivo de imagen / NASA　 16:9"
          />
        </div>
        <section className="cb-access-form">{children}</section>
      </main>
      <footer className="cb-footer">
        <div className="cb-footer-inner">
          <span>Video Wizard / Cabina</span>
        </div>
      </footer>
    </div>
  );
}
