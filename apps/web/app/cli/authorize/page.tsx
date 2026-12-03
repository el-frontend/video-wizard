import Link from 'next/link';
import { AccessFrame } from '@/components/cabina/access-frame';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { auth, betterAuthServer } from '@/auth';
import { Button } from '@workspace/ui/components/button';

export const metadata = { referrer: 'no-referrer' } as const;

const authorizePath = '/cli/authorize';
const codeFormat = /^[A-Z0-9]{4}-?[A-Z0-9]{4}$/;

async function answerRequest(expectedAccount: string, form: FormData) {
  const userCode = form.get('user_code');
  const decision = form.get('decision');
  if (
    typeof userCode !== 'string' ||
    !codeFormat.test(userCode) ||
    (decision !== 'approve' && decision !== 'deny')
  ) {
    redirect(authorizePath + '?result=invalid');
  }

  const requestHeaders = await headers();
  if (requestHeaders.get('origin') !== betterAuthServer.options.baseURL) {
    redirect(authorizePath + '?result=invalid');
  }
  const identity = await auth();
  if (!identity) {
    redirect('/signin?callbackUrl=' + encodeURIComponent(authorizePath + '?user_code=' + userCode));
  }

  if (identity.user.id !== expectedAccount) {
    redirect(authorizePath + '?user_code=' + userCode + '&result=account-changed');
  }

  try {
    // Better Auth links the code to the current account before accepting a decision.
    await betterAuthServer.api.deviceVerify({
      headers: requestHeaders,
      query: { user_code: userCode },
    });
    const body = { userCode };
    if (decision === 'approve') {
      await betterAuthServer.api.deviceApprove({ headers: requestHeaders, body });
    } else {
      await betterAuthServer.api.deviceDeny({ headers: requestHeaders, body });
    }
  } catch {
    redirect(authorizePath + '?result=invalid');
  }

  redirect(authorizePath + '?result=' + decision);
}

export default async function AuthorizeCliPage({
  searchParams,
}: {
  searchParams: Promise<{ user_code?: string | string[]; result?: string | string[] }>;
}) {
  const { user_code: userCode, result } = await searchParams;
  const validCode = typeof userCode === 'string' && codeFormat.test(userCode);
  const status =
    result === 'approve'
      ? 'CLI autorizado. Ya puedes cerrar esta pestaña y volver a la terminal.'
      : result === 'deny'
        ? 'Solicitud rechazada.'
        : result === 'invalid' || !validCode
          ? 'La solicitud no es válida o ya caducó. Vuelve a ejecutar el comando de inicio de sesión.'
          : null;
  const entry = userCode === undefined && result === undefined;
  const identity = status ? null : await auth();
  const displayedAccount = identity?.user.id;
  async function submit(form: FormData) {
    'use server';
    if (!displayedAccount) redirect(authorizePath + '?result=invalid');
    await answerRequest(displayedAccount, form);
  }

  const signIn =
    '/signin?callbackUrl=' + encodeURIComponent(authorizePath + '?user_code=' + userCode);

  return (
    <AccessFrame>
      <h1>Autorizar Video Wizard CLI</h1>
      {entry ? (
        <form action={authorizePath} method="get" className="cb-code-form">
          <p>Introduce el código que aparece al iniciar sesión en la terminal.</p>
          <label htmlFor="device-code">Código del dispositivo</label>
          <input
            id="device-code"
            name="user_code"
            autoCapitalize="characters"
            autoComplete="off"
            pattern="[A-Z0-9]{4}-?[A-Z0-9]{4}"
            placeholder="XXXX-XXXX"
            required
            maxLength={9}
          />
          <Button type="submit">Continuar</Button>
        </form>
      ) : status ? (
        <p role="status">{status}</p>
      ) : identity ? (
        <>
          <p>
            El CLI podrá acceder a Studio con la cuenta <strong>{identity.user.email}</strong>.
            Comprueba que este código coincide con el de tu terminal y autoriza solo si tú iniciaste
            la solicitud.
          </p>
          <p className="cb-pair-code" aria-label="Código del dispositivo">
            {userCode}
          </p>
          {result === 'account-changed' && (
            <p role="status">Tu cuenta cambió. Comprueba la cuenta actual antes de autorizar.</p>
          )}
          <form action={submit} className="flex flex-wrap gap-3">
            <input type="hidden" name="user_code" value={userCode} />
            <Button type="submit" name="decision" value="approve" className="min-h-12">
              Autorizar CLI
            </Button>
            <Button
              type="submit"
              name="decision"
              value="deny"
              variant="outline"
              className="min-h-12"
            >
              Rechazar
            </Button>
          </form>
        </>
      ) : (
        <Button asChild className="min-h-12">
          <Link href={signIn}>Iniciar sesión para continuar</Link>
        </Button>
      )}
    </AccessFrame>
  );
}
