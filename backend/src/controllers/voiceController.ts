import type { FastifyReply, FastifyRequest } from 'fastify';
import { TTSService } from '../services/tts.service.js';
import { MurfTTSService } from '../services/murfttsService.js';
import { DEFAULT_MURF_VOICE_ID, isAllowedMurfVoice } from '../constants/murf-voices.js';

export class VoiceController {
  private diagramTts = new TTSService();
  private podcastTts = new MurfTTSService();

  async preview(request: FastifyRequest, reply: FastifyReply) {
    const body = request.body as {
      voiceId?: string;
      text?: string;
      source?: 'diagram' | 'podcast';
    };

    const resolvedVoiceId = body.voiceId?.trim() || DEFAULT_MURF_VOICE_ID;

    if (!isAllowedMurfVoice(resolvedVoiceId)) {
      return reply.code(400).send({ error: 'Invalid voiceId' });
    }

    const text = body.text?.trim() || `Hi, I am ${resolvedVoiceId}. Let's learn together.`;
    const source = body.source === 'podcast' ? 'podcast' : 'diagram';

    const audioUrl =
      source === 'podcast'
        ? await this.podcastTts.previewVoice(text, resolvedVoiceId)
        : await this.diagramTts.previewVoice(text, resolvedVoiceId);

    return reply.send({ audioUrl });
  }
}
