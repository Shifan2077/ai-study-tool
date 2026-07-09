import { ENV } from '../config/env-config.js';
import logger from '../utils/logger.js';
import { DEFAULT_MURF_VOICE_ID } from '../constants/murf-voices.js';

export interface MurfGenerateResponse {
  audioFile: string;
}

export class MurfTTSService {
  private log = logger.child({ module: 'murf-tts-service' });
  private apiKey: string;
  private baseUrl = 'https://api.murf.ai';
  private voiceId = DEFAULT_MURF_VOICE_ID;

  constructor() {
    this.apiKey = ENV.MURF_PODCAST_API_KEY;
  }

  async generateAudio(text: string, voiceId: string = this.voiceId): Promise<string> {
    try {
      // Murf API has 3000 character limit
      const maxCharacters = 3000;
      let truncatedText = text;

      if (text.length > maxCharacters) {
        this.log.warn(`Text exceeds ${maxCharacters} characters (${text.length}), truncating...`);
        // Truncate and add ellipsis
        truncatedText = text.substring(0, maxCharacters - 3) + '...';
      }

      this.log.debug(`Submitting text to Murf AI: ${truncatedText.substring(0, 100)}...`);

      const requestBody = {
        text: truncatedText,
        voiceId,
        format: 'MP3'
      };

      const response = await fetch(`${this.baseUrl}/v1/speech/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-key': this.apiKey
        },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorData = (await response.json()) as unknown;
        throw new Error(`Murf API error: ${response.status} - ${JSON.stringify(errorData)}`);
      }

      const data = (await response.json()) as MurfGenerateResponse;

      // Log the actual response to debug structure
      this.log.debug({ murfResponse: data }, 'Murf API response received');

      if (!data.audioFile) {
        this.log.error(
          { responseBody: JSON.stringify(data) },
          'No audioFile in Murf response - check API response structure'
        );
        throw new Error(`No audioFile returned from Murf API. Response: ${JSON.stringify(data)}`);
      }

      this.log.info(`Successfully generated audio, audioFile URL: ${data.audioFile}`);
      return data.audioFile;
    } catch (error) {
      this.log.error({ error }, 'Error submitting audio generation to Murf');
      throw error;
    }
  }

  async previewVoice(text: string, voiceId: string): Promise<string> {
    return this.generateAudio(text, voiceId);
  }

  /**
   * Calculate approximate duration in seconds for text
   * Speaking rate ~150 words per minute
   */
  calculateApproximateDuration(text: string): number {
    const wordCount = text.split(/\s+/).length;
    const wordsPerSecond = 150 / 60; // ~2.5 words per second
    return Math.ceil(wordCount / wordsPerSecond);
  }
}
