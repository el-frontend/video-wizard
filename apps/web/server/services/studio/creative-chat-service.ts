import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  CreativeMessageSchema,
  type CreativeArtifact,
  type CreativeTurn,
} from '@workspace/video-project';
import type { db } from '@/server/db';
import { studioCreativeTurns as turns, studioProjects } from '@/server/db/schema';
import { ValidationError } from '@/server/lib/utils';
import { ProjectNotFoundError } from './project-service';

type Database = typeof db;
type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
type Connection = Database | Tx;
const projectId = z.uuid();
const leaseMs = 5 * 60_000;

function message(raw: unknown) {
  const parsed = CreativeMessageSchema.safeParse(raw);
  if (!parsed.success) throw new ValidationError('Escribe un mensaje de hasta 6000 caracteres.');
  return parsed.data;
}

function scope(owner: string, project: string) {
  return and(eq(turns.projectId, project), eq(turns.ownerId, owner));
}

function publicTurn(row: typeof turns.$inferSelect): CreativeTurn {
  const { id, requestId, source, prompt, reply, artifacts, status, createdAt } = row;
  return {
    id,
    ...(requestId && { requestId }),
    source,
    prompt,
    reply,
    artifacts,
    status: status === 'pending' && Date.now() - createdAt.getTime() >= leaseMs ? 'failed' : status,
  };
}

async function history(db: Connection, owner: string, project: string) {
  const rows = await db
    .select()
    .from(turns)
    .where(scope(owner, project))
    .orderBy(desc(turns.sequence))
    .limit(200);
  const exchanges: CreativeTurn[] = [];
  const waiting = new Map<string, number>();
  for (const row of rows.reverse()) {
    const turn = publicTurn(row);
    const index = turn.requestId ? waiting.get(turn.requestId) : undefined;
    if (index !== undefined && turn.reply) {
      const question = exchanges[index]!;
      exchanges[index] = { ...turn, id: question.id, prompt: question.prompt };
      waiting.delete(turn.requestId!);
    } else {
      if (turn.requestId && turn.status === 'queued') waiting.set(turn.requestId, exchanges.length);
      exchanges.push(turn);
    }
  }
  return exchanges.slice(-100);
}

export class CreativeTurnConflict extends Error {}

export class CreativeChatService {
  constructor(private readonly database: Connection) {}

  async list(owner: string, project: string) {
    if (!projectId.safeParse(project).success) throw new ProjectNotFoundError();
    const [owned] = await this.database
      .select({ id: studioProjects.id })
      .from(studioProjects)
      .where(and(eq(studioProjects.id, project), eq(studioProjects.ownerId, owner)));
    if (!owned) throw new ProjectNotFoundError();
    return history(this.database, owner, project);
  }

  async append(
    owner: string,
    project: string,
    requestId: string,
    source: 'codex' | 'claude',
    prompt: string,
    raw: unknown,
    artifacts: CreativeArtifact[] = []
  ) {
    const input = message(raw);
    // RequestService holds the request row lock throughout this reply.
    const exchange = await this.database
      .select({ id: turns.id, status: turns.status })
      .from(turns)
      .where(and(scope(owner, project), eq(turns.requestId, requestId)));
    if (exchange.some((turn) => turn.status === 'completed' && turn.id !== input.id))
      throw new CreativeTurnConflict('Esta solicitud ya tiene una respuesta.');
    const promptText = exchange.some((turn) => turn.status === 'queued') ? null : prompt;
    const [inserted] = await this.database
      .insert(turns)
      .values({
        id: input.id,
        ownerId: owner,
        projectId: project,
        requestId,
        source,
        prompt: promptText,
        reply: input.message,
        status: 'completed',
        artifacts,
      })
      .onConflictDoNothing({ target: [turns.projectId, turns.id] })
      .returning();
    if (inserted) return publicTurn(inserted);
    const [previous] = await this.database
      .select()
      .from(turns)
      .where(and(scope(owner, project), eq(turns.id, input.id)));
    if (
      previous?.requestId !== requestId ||
      previous.source !== source ||
      previous.prompt !== promptText ||
      previous.reply !== input.message
    ) {
      throw new CreativeTurnConflict('El identificador ya corresponde a otro mensaje.');
    }
    return publicTurn(previous);
  }
}
