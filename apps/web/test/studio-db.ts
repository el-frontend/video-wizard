import { randomUUID } from 'node:crypto';
import { authFixture } from '../server/auth/auth-test-fixture';
import { users } from '../server/db/schema';

export async function openStudioTestDb() {
  const fixture = await authFixture();
  return {
    ...fixture,
    async createOwner() {
      const id = randomUUID();
      await fixture.db.insert(users).values({ id, email: 'studio-test-' + id + '@example.test' });
      return id;
    },
  };
}
