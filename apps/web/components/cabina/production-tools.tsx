import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { VoiceCassette } from '@/features/studio-voice/voice-cassette';

const tools = [
  {
    href: '/herramientas/voz',
    name: 'Cabina de voz',
    action: 'Generar una locución',
    copy: 'Dar voz a un fragmento de guion.',
    art: 'tape',
  },
  {
    href: '/shorts',
    name: 'Shorts',
    action: 'Recortar un short',
    copy: 'Definir entradas y salidas.',
    art: 'reel',
  },
  {
    href: '/subtitle-generator',
    name: 'Subtítulos',
    action: 'Añadir subtítulos',
    copy: 'Corregir frases y tiempos.',
    art: 'captions',
  },
  {
    href: '/video-wizard',
    name: 'Análisis de vídeo',
    action: 'Analizar un vídeo',
    copy: 'Localizar fragmentos utilizables.',
    art: 'score',
  },
  {
    href: '/content-intelligence',
    name: 'Análisis de texto',
    action: 'Analizar una transcripción',
    copy: 'Encontrar un gancho en el texto.',
    art: 'paper',
  },
] as const;

export function ProductionTools({ gallery = false }: { gallery?: boolean }) {
  return (
    <ul className={gallery ? 'cb-tool-gallery' : 'cb-tool-list'}>
      {tools.map(({ href, name, action, copy, art }) => (
        <li key={href}>
          <Link href={href}>
            {gallery && (
              <div className={'cb-tool-art cb-tool-' + art} aria-hidden="true">
                {art === 'tape' ? (
                  <VoiceCassette />
                ) : art === 'reel' || art === 'score' ? (
                  <>
                    <Image
                      src={art === 'reel' ? '/cabina/astronaut.webp' : '/cabina/control.webp'}
                      alt=""
                      fill
                      sizes="(max-width:640px) 46vw, 42vw"
                    />
                    <i />
                  </>
                ) : art === 'captions' ? (
                  <b>
                    El polvo
                    <br />
                    <em>habla.</em>
                  </b>
                ) : (
                  <b>
                    ¿A qué suena
                    <br />
                    una fotografía?
                  </b>
                )}
              </div>
            )}
            <div className="cb-tool-name">
              <strong>{gallery ? name : action}</strong>
              <ArrowUpRight size={17} aria-hidden="true" />
            </div>
            <small>{copy}</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}
