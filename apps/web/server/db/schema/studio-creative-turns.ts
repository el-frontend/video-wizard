import {
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import type { CreativeTurn, CreativeTurnStatus } from '@workspace/video-project';
import { studioProjects } from './studio-projects';
import { studioRequests } from './studio-requests';

export const studioCreativeTurns = pgTable(
  'studio_creative_turns',
  {
    sequence: integer().primaryKey().generatedAlwaysAsIdentity(),
    id: uuid().notNull(),
    projectId: uuid('project_id').notNull(),
    ownerId: uuid('owner_id').notNull(),
    requestId: uuid('request_id').references(() => studioRequests.id, { onDelete: 'set null' }),
    source: text().$type<CreativeTurn['source']>().notNull(),
    prompt: text(),
    reply: text(),
    status: text().$type<CreativeTurnStatus>().notNull(),
    artifacts: jsonb().$type<CreativeTurn['artifacts']>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'studio_creative_turns_project_owner_fk',
      columns: [table.projectId, table.ownerId],
      foreignColumns: [studioProjects.id, studioProjects.ownerId],
    }).onDelete('cascade'),
    index('studio_creative_turns_project_sequence_idx').on(table.projectId, table.sequence),
    unique('studio_creative_turns_project_id_unique').on(table.projectId, table.id),
  ]
);
