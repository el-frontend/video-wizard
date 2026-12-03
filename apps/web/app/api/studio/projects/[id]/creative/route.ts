import { db } from '@/server/db';
import { CreativeChatService } from '@/server/services/studio/creative-chat-service';
import { projectResponse } from '../../http';
import type { Context } from '../../../companion/http';

const chat = new CreativeChatService(db);

export function GET(request: Request, { params }: Context) {
  return projectResponse(request, async (owner) => chat.list(owner, (await params).id));
}
