 
 
import type { PrismaClient } from '@prisma/client';
import logger from '../../utils/logger.js';
import { PodcastService } from '../podcastService.js';

const log = logger.child({ module: 'generate-podcast-job' });

export function queueGeneratePodcast(
  podcastId: string,
  userId: string,
  documentId: string,
  prompt: string,
  voiceId: string,
  prisma: PrismaClient
): void {
  setImmediate(() => {
    void (async () => {
      try {
        log.info(`Starting podcast generation for "${prompt}" on document ${documentId}`);

        const podcastService = new PodcastService();

        // Update status to PROCESSING
        await prisma.podcast.update({
          where: { podcastId },
          data: { status: 'PROCESSING' }
        });

        // Generate summary
        const { summary } = await podcastService.generateSummary(userId, documentId, prompt);

        // Generate audio and upload to S3
        const { audioUrl, duration } = await podcastService.generateAndUploadAudio(summary, podcastId, voiceId);

        // Update podcast with completed status and audio URL
        await prisma.podcast.update({
          where: { podcastId },
          data: {
            status: 'COMPLETED',
            audioUrl,
            duration
          }
        });

        log.info(`Successfully completed podcast generation: ${podcastId}, duration: ${duration}s`);
      } catch (error: unknown) {
        const err = error instanceof Error ? error : new Error(String(error));

        log.error({ err, podcastId }, `Error generating podcast. Setting status to FAILED.`);

        // Update podcast status to FAILED
        try {
          await prisma.podcast.update({
            where: { podcastId },
            data: { status: 'FAILED' }
          });
        } catch (updateError) {
          log.error({ updateError, podcastId }, 'Failed to update podcast status to FAILED');
        }
      }
    })();
  });
}
