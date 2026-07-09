import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class AudioService {
  private audio: HTMLAudioElement | null = null;
  private pausedTime = 0;

  async play(src: string, resume = false): Promise<void> {
    console.log('[Audio] play called:', src, { resume });

    // Create new audio if needed or if source changed
    const normalizedSrc = src.startsWith('http') ? src : location.origin + src;

    if (!this.audio || this.audio.src !== normalizedSrc) {
      this.audio = new Audio(src);
      this.audio.preload = 'auto';
      this.pausedTime = 0;
    }

    if (resume && this.pausedTime > 0) {
      this.audio.currentTime = this.pausedTime;
    }

    return new Promise((resolve) => {
      if (!this.audio) return resolve();

      // Set up event handlers
      this.audio.onended = () => {
        console.log('[Audio] ended');
        this.pausedTime = 0;
        resolve();
      };

      this.audio.onerror = () => {
        console.error(
          '[Audio] Failed to load. If the request returns 403 Forbidden, the backend must return presigned S3 URLs (or make the bucket/objects publicly readable and set CORS). src:',
          src,
        );
        resolve(); // ⚠️ do NOT block animation
      };

      // Try to play immediately
      this.audio
        .play()
        .then(() => {
          console.log('[Audio] started playing');
        })
        .catch((err) => {
          console.error(
            '[Audio] play() failed (often due to 403 from S3). Use presigned URLs from the backend. Error:',
            err,
          );
          resolve(); // ⚠️ fail-safe - don't block animation
        });
    });
  }

  pause() {
    if (!this.audio) return;
    this.pausedTime = this.audio.currentTime;
    this.audio.pause();
    console.log('[Audio] paused at', this.pausedTime);
  }

  stop() {
    if (!this.audio) return;
    this.audio.pause();
    this.audio.currentTime = 0;
    this.pausedTime = 0;
    console.log('[Audio] stopped');
  }

  hasPausedAudio(): boolean {
    return this.pausedTime > 0;
  }

  /**
   * Expose underlying audio element for components that need
   * to track progress / attach additional listeners.
   */
  getAudioElement(): HTMLAudioElement | null {
    return this.audio;
  }
}
