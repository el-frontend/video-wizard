import Link from 'next/link';
import { AccessFrame } from '@/components/cabina/access-frame';

export default function NotFound() {
  return (
    <AccessFrame>
      <h1>Vista no disponible</h1>
      <p className="cb-intro">Comprueba el enlace o busca el proyecto en tu estantería.</p>
      <Link href="/projects" className="cb-primary">
        Ver mis proyectos
      </Link>
    </AccessFrame>
  );
}
