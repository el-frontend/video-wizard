'use client';

import Link from 'next/link';
import { AccessFrame } from '@/components/cabina/access-frame';
import { CredentialsForm } from './credentials-form';
import { clearAccessToken } from '@/lib/authenticated-fetch';

export function PublicAuth({ signup = false, returnTo }: { signup?: boolean; returnTo: string }) {
  const target = (signup ? '/signin' : '/signup') + '?callbackUrl=' + encodeURIComponent(returnTo);
  return (
    <AccessFrame>
      <h1>{signup ? 'Crear cuenta' : 'Iniciar sesión'}</h1>
      <p className="cb-intro">
        {signup
          ? 'Abre tu estudio y empieza con una idea.'
          : 'Abre tu estudio para continuar con tus proyectos.'}
      </p>
      <CredentialsForm
        signup={signup}
        onSuccess={() => {
          clearAccessToken();
          window.location.replace(returnTo);
        }}
      />
      <p className="cb-switch-auth">
        {signup ? '¿Ya tienes una cuenta?' : '¿Aún no tienes cuenta?'}{' '}
        <Link className="cb-quiet" href={target}>
          {signup ? 'Iniciar sesión' : 'Crear cuenta'}
        </Link>
      </p>
      <Link className="cb-quiet" href="/docs">
        Documentación
      </Link>
    </AccessFrame>
  );
}
