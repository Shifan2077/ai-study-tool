 
 
import fetch from 'node-fetch';
import type { DiagramNode } from './gemini.service.js';
import { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ENV } from '../config/env-config.js';
import logger from '../utils/logger.js';
import { DEFAULT_MURF_VOICE_ID } from '../constants/murf-voices.js';

const MURF_TTS_URL = 'https://api.murf.ai/v1/speech/generate';

interface MurfGenerateResponse {
  audioFile?: string;
}

export class TTSService {
  private log = logger.child({ module: 'tts-service' });
  private s3Client: S3Client;

  constructor() {
    this.s3Client = new S3Client({
      region: ENV.AWS_REGION,
      credentials: {
        accessKeyId: ENV.AWS_S3_ACCESS_KEY_ID,
        secretAccessKey: ENV.AWS_S3_SECRET_ACCESS_KEY
      }
    });
  }

  /* =========================
     SAFE FILENAME SANITIZER
     ========================= */
  private safeFileName(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
  }

  /* =========================
     GENERATE PRESIGNED URL
     ========================= */
  private async generatePresignedUrl(fileName: string): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: ENV.AWS_S3_BUCKET_NAME,
      Key: `audio/${fileName}`
    });

    const presignedUrl = await getSignedUrl(this.s3Client, command, {
      expiresIn: 3600
    });

    return presignedUrl;
  }

  private async generatePresignedUrlForKey(key: string): Promise<string> {
    const command = new GetObjectCommand({
      Bucket: ENV.AWS_S3_BUCKET_NAME,
      Key: key
    });

    const presignedUrl = await getSignedUrl(this.s3Client, command, {
      expiresIn: 3600
    });

    return presignedUrl;
  }

  /* =========================
     LOW-LEVEL: single TTS call
     ========================= */
  private async generateAudioFile(text: string, fileName: string, voiceId: string): Promise<string> {
    const res = await fetch(MURF_TTS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': ENV.MURF_API_KEY
      },
      body: JSON.stringify({
        text,
        voiceId,
        format: 'MP3'
      })
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Murf TTS failed: ${err}`);
    }

    const data = (await res.json()) as MurfGenerateResponse;

    if (!data.audioFile) {
       
      this.log.error('[MURF RAW RESPONSE]', data);
      throw new Error('audioFile URL missing in Murf response');
    }

     
    const audioRes = await fetch(data.audioFile);
    const buffer = Buffer.from(await audioRes.arrayBuffer());

    // Upload to S3
    const uploadCommand = new PutObjectCommand({
      Bucket: ENV.AWS_S3_BUCKET_NAME,
      Key: `audio/${fileName}`,
      Body: buffer,
      ContentType: 'audio/mpeg'
    });

    await this.s3Client.send(uploadCommand);

    // Return presigned URL
    const presignedUrl = await this.generatePresignedUrl(fileName);
    return presignedUrl;
  }

  /* =========================
     HIGH-LEVEL: diagram TTS
     ========================= */
  async generateTtsAudio(nodes: DiagramNode[]): Promise<Record<string, string>> {
    return this.generateTtsAudioWithVoice(nodes, DEFAULT_MURF_VOICE_ID);
  }

  async generateTtsAudioWithVoice(nodes: DiagramNode[], voiceId: string): Promise<Record<string, string>> {
    const audioMap: Record<string, string> = {};

    for (const node of nodes) {
      const key = this.safeFileName(node.label);
      const voiceKey = this.safeFileName(voiceId);

      const fileName = `${voiceKey}_${key}.mp3`;

      const headCommand = new HeadObjectCommand({
        Bucket: ENV.AWS_S3_BUCKET_NAME,
        Key: `audio/${fileName}`
      });

      let audioUrl: string;

      try {
        await this.s3Client.send(headCommand);
        this.log.info(`Using cached audio: ${fileName}`);
        audioUrl = await this.generatePresignedUrl(fileName);
      } catch {
        this.log.info(`Generating TTS for: ${node.label}`);
        audioUrl = await this.generateAudioFile(node.explanation, fileName, voiceId);
      }

      audioMap[key] = audioUrl;
    }

    return audioMap;
  }

  buildAudioKeyMap(nodes: DiagramNode[], voiceId: string = DEFAULT_MURF_VOICE_ID): Record<string, string> {
    const audioKeyMap: Record<string, string> = {};
    const voiceKey = this.safeFileName(voiceId);

    for (const node of nodes) {
      const key = this.safeFileName(node.label);
      audioKeyMap[key] = `audio/${voiceKey}_${key}.mp3`;
    }

    return audioKeyMap;
  }

  async signAudioKeyMap(audioKeyMap: Record<string, string>): Promise<Record<string, string>> {
    const audioMap: Record<string, string> = {};
    const entries = Object.entries(audioKeyMap);

    for (const [key, s3Key] of entries) {
      audioMap[key] = await this.generatePresignedUrlForKey(s3Key);
    }

    return audioMap;
  }

  async previewVoice(text: string, voiceId: string): Promise<string> {
    const res = await fetch(MURF_TTS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': ENV.MURF_API_KEY
      },
      body: JSON.stringify({
        text,
        voiceId,
        format: 'MP3'
      })
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Murf preview failed: ${err}`);
    }

    const data = (await res.json()) as MurfGenerateResponse;

    if (!data.audioFile) {
      this.log.error({ responseBody: JSON.stringify(data) }, 'audioFile URL missing in Murf preview response');
      throw new Error('audioFile URL missing in Murf preview response');
    }

    return data.audioFile;
  }
}
