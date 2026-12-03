import { index, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './users';
import { studioAssets } from './studio-assets';

export const studioVoiceConnections = pgTable('studio_voice_connections', {
  ownerId: uuid('owner_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  encryptedKey: text('encrypted_key').notNull(),
});

export const studioVoiceClips = pgTable(
  'studio_voice_clips',
  {
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    requestId: uuid('request_id').notNull(),
    inputHash: text('input_hash').notNull(),
    assetId: uuid('asset_id').references(() => studioAssets.id, { onDelete: 'cascade' }),
    failure: text(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerId, table.requestId] }),
    index('studio_voice_clips_recent_idx').on(table.ownerId, table.createdAt),
  ]
);
