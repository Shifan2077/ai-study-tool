// import { ENV } from '../config/env-config.js';
// import logger from '../utils/logger.js';

// export class GoogleCloudTTSService {
//   private log = logger.child({ module: 'google-tts-service' });
//   private apiKey: string;

//   constructor() {
//     this.apiKey = ENV.GOOGLE_TTS_API_KEY;
//   }

//   async generateAudio(text: string): Promise<Buffer> {
//     try {
//       this.log.debug(`Generating audio for text: ${text.substring(0, 100)}...`);

//       const requestBody = {
//         input: { text: text },
//         voice: {
//           languageCode: 'en-US',
//           name: 'en-US-Neural2-D' // Natural male voice
//         },
//         audioConfig: {
//           audioEncoding: 'MP3',
//           speakingRate: 1.0,
//           pitch: 0
//         }
//       };

//       const response = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${this.apiKey}`, {
//         method: 'POST',
//         headers: {
//           'Content-Type': 'application/json'
//         },
//         body: JSON.stringify(requestBody)
//       });

//       if (!response.ok) {
//         const errorData = (await response.json()) as unknown;
//         throw new Error(`Google TTS API error: ${response.status} - ${JSON.stringify(errorData)}`);
//       }

//       const data = (await response.json()) as { audioContent?: string };

//       if (!data.audioContent) {
//         throw new Error('No audio content in response');
//       }

//       // audioContent is base64 encoded
//       const audioBuffer = Buffer.from(data.audioContent, 'base64');

//       this.log.info(`Successfully generated audio: ${audioBuffer.length} bytes`);
//       return audioBuffer;
//     } catch (error) {
//       this.log.error({ error }, 'Error generating audio with Google TTS');
//       throw error;
//     }
//   }

//   /**
//    * Calculate approximate duration in seconds for text
//    * Google TTS typically speaks at ~150 words per minute
//    */
//   calculateApproximateDuration(text: string): number {
//     const wordCount = text.split(/\s+/).length;
//     const wordsPerSecond = 150 / 60; // ~2.5 words per second
//     return Math.ceil(wordCount / wordsPerSecond);
//   }
// }
