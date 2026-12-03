import { db } from '@/server/db';
import { SpeechService } from './speech-service';

export const speech = new SpeechService(db);
