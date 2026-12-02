import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { authFixture, authOptions, baseURL, protocol, responseCookie } from './auth-test-fixture';
import { createAuth } from './config';
import { resolveIdentity } from './user-jwt';

it('issues a separate session after browser approval and consumes the device code once', async () => {
  const fixture = await authFixture();
  try {
    const server = createAuth(fixture.db, authOptions);
    const browser = await server.handler(
      protocol('sign-up/email', {
        name: 'CLI creator',
        email: 'cli@example.test',
        password: randomUUID(),
      })
    );
    expect(browser.status).toBe(200);
    const browserHeaders = new Headers({ cookie: responseCookie(browser), origin: baseURL });
    const browserIdentity = await resolveIdentity(fixture.db, server, browserHeaders);
    expect(browserIdentity).toBeTruthy();

    const requestCode = () =>
      server.handler(protocol('device/code', { client_id: 'video-wizard-cli' }));
    expect((await requestCode()).status).toBe(200);
    await fixture.pool.query(
      "UPDATE auth_device_codes SET expires_at = now() - interval '1 minute'"
    );
    const start = await requestCode();
    expect((await fixture.pool.query('SELECT count(*) FROM auth_device_codes')).rows).toEqual([
      { count: '1' },
    ]);
    expect(start.status).toBe(200);
    const code = await start.json();
    expect(new URL(code.verification_uri_complete).pathname).toBe('/cli/authorize');
    const body = { userCode: code.user_code };
    const query = { user_code: code.user_code };
    const exchange = () =>
      server.handler(
        protocol('device/token', {
          client_id: 'video-wizard-cli',
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
          device_code: code.device_code,
        })
      );
    const pending = await exchange();
    expect(await pending.json()).toMatchObject({ error: 'authorization_pending' });
    expect(responseCookie(pending)).toBe('');
    await expect(server.api.deviceApprove({ headers: new Headers(), body })).rejects.toThrow();

    await server.api.deviceVerify({ headers: browserHeaders, query });
    await server.api.deviceApprove({ headers: browserHeaders, body });
    // Move the previous poll past the interval without sleeping in the integration test.
    await fixture.pool.query(
      "UPDATE auth_device_codes SET last_polled_at = now() - interval '10 seconds'"
    );
    const result = await exchange();
    expect(result.status).toBe(200);
    const cookie = responseCookie(result);
    expect(cookie).toContain('__Secure-better-auth.session_token=');
    const cliHeaders = new Headers({ cookie, origin: baseURL });
    const cliIdentity = await resolveIdentity(fixture.db, server, cliHeaders, 'POST');
    expect(cliIdentity?.user.id).toBe(browserIdentity?.user.id);
    expect(cliIdentity?.session.id).not.toBe(browserIdentity?.session.id);
    expect((await exchange()).ok).toBe(false);

    await server.handler(protocol('sign-out', {}, cookie));
    expect(await resolveIdentity(fixture.db, server, cliHeaders)).toBeNull();
    expect(await resolveIdentity(fixture.db, server, browserHeaders)).toEqual(browserIdentity);
  } finally {
    await fixture.close();
  }
}, 20_000);
