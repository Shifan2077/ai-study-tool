import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { ENV } from '../config/env-config.js';
import logger from '../utils/logger.js';
import { Readable } from 'stream';

export interface StoredDiagramPayload {
  diagramId: string;
  documentId: string | null;
  topic: string;
  voiceId: string;
  mermaid: string;
  nodes: Array<{ label: string; explanation: string }>;
  audioKeyMap: Record<string, string>;
  createdAt: string;
}

export class DiagramStorageService {
  private log = logger.child({ module: 'diagram-storage' });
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

  private getKey(userId: string, diagramId: string): string {
    return `diagrams/${userId}/${diagramId}.json`;
  }

  async saveDiagram(userId: string, payload: StoredDiagramPayload): Promise<string> {
    const key = this.getKey(userId, payload.diagramId);

    await this.s3Client.send(
      new PutObjectCommand({
        Bucket: ENV.AWS_S3_BUCKET_NAME,
        Key: key,
        Body: JSON.stringify(payload),
        ContentType: 'application/json'
      })
    );

    return key;
  }

  async getDiagram(userId: string, diagramId: string): Promise<StoredDiagramPayload> {
    const key = this.getKey(userId, diagramId);

    const result = await this.s3Client.send(
      new GetObjectCommand({
        Bucket: ENV.AWS_S3_BUCKET_NAME,
        Key: key
      })
    );

    const body = await this.streamToString(result.Body);

    try {
      return JSON.parse(body) as StoredDiagramPayload;
    } catch (error) {
      this.log.error({ error }, 'Failed to parse diagram JSON from S3');
      throw new Error('Invalid diagram payload in storage');
    }
  }

  private normalizeChunk(chunk: unknown): Buffer {
    if (Buffer.isBuffer(chunk)) {
      return chunk;
    }
    if (typeof chunk === 'string') {
      return Buffer.from(chunk);
    }
    if (chunk instanceof Uint8Array) {
      return Buffer.from(chunk);
    }
    throw new Error('Unsupported stream chunk type');
  }

  private async streamToString(body: unknown): Promise<string> {
    if (!body) {
      throw new Error('Empty S3 response body');
    }

    if (typeof body === 'string') {
      return body;
    }

    if (Buffer.isBuffer(body)) {
      return body.toString('utf-8');
    }

    if (body instanceof Uint8Array) {
      return Buffer.from(body).toString('utf-8');
    }

    if (body instanceof Readable) {
      const chunks: Buffer[] = [];
      for await (const chunk of body) {
        chunks.push(this.normalizeChunk(chunk));
      }
      return Buffer.concat(chunks).toString('utf-8');
    }

    const bodyAny = body as { getReader?: () => ReadableStreamDefaultReader<Uint8Array> };
    if (typeof bodyAny.getReader === 'function') {
      const reader = bodyAny.getReader();
      const chunks: Uint8Array[] = [];
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf-8');
    }

    throw new Error('Unsupported S3 response body type');
  }
}
