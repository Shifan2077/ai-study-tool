import {
  Component,
  OnInit,
  OnDestroy,
  signal,
  computed,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  LucideAngularModule,
  Headphones,
  Send,
  Loader2,
  Play,
  Pause,
  AlertCircle,
} from 'lucide-angular';
import {
  PodcastService,
  Podcast,
} from '../../core/services/podcast/podcast.service';
import { DocumentService } from '../../core/services/document/document.service';
import { DocumentSelectorComponent } from '../../shared/document-selector/document-selector.component';
import { AudioService } from '../../core/services/audio.service';
import { VoiceService } from '../../core/services/voice.service';
import { Subscription } from 'rxjs';
import { animate, stagger } from 'motion';
import {
  DEFAULT_MURF_VOICE_ID,
  MURF_VOICES,
  MurfVoice,
} from '../../core/constants/murf-voices';

interface SelectedDocument {
  documentId: string;
  documentName: string;
}

@Component({
  selector: 'app-podcast',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LucideAngularModule,
    DocumentSelectorComponent,
  ],
  templateUrl: './podcast.component.html',
  styleUrl: './podcast.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PodcastComponent implements OnInit, OnDestroy {
  readonly Headphones = Headphones;
  readonly Send = Send;
  readonly Loader2 = Loader2;
  readonly Play = Play;
  readonly Pause = Pause;
  readonly AlertCircle = AlertCircle;

  private podcastService = inject(PodcastService);
  readonly documentService = inject(DocumentService);
  private audioService = inject(AudioService);
  private voiceService = inject(VoiceService);
  private cdr = inject(ChangeDetectorRef);

  // Form state
  readonly selectedDocument = signal<SelectedDocument | null>(null);
  readonly prompt = signal('');
  readonly characterCount = computed(() => this.prompt().length);
  readonly voices: MurfVoice[] = MURF_VOICES;
  readonly selectedVoiceId = signal(DEFAULT_MURF_VOICE_ID);
  readonly previewLoading = signal(false);
  readonly previewUrl = signal<string | null>(null);

  // Generation state
  readonly isGenerating = signal(false);
  readonly pollingInProgress = signal(false);
  readonly currentPodcastId = signal<string | null>(null);
  readonly generationError = signal<string | null>(null);
  readonly generationSuccess = signal(false);
  readonly showReloadPrompt = signal(false);

  // ✅ NEW: Local audio state for newly generated podcast
  readonly currentAudioUrl = signal<string | null>(null);
  readonly currentAudioDuration = signal<number | null>(null);

  // Podcast list state
  readonly podcasts = this.podcastService.podcasts;
  readonly isLoadingPodcasts = signal(false);
  readonly podcastsError = signal<string | null>(null);

  // Audio player state
  readonly playingPodcastId = signal<string | null>(null);
  readonly isPlaying = signal(false);
  readonly currentTime = signal(0);
  readonly totalDuration = signal(0);
  readonly progress = computed(() => {
    const duration = this.totalDuration();
    return duration > 0 ? (this.currentTime() / duration) * 100 : 0;
  });

  readonly isSubmitDisabled = computed(
    () =>
      !this.selectedDocument() ||
      this.prompt().trim() === '' ||
      this.isGenerating() ||
      this.pollingInProgress(),
  );

  private pollingSubscription: Subscription | null = null;
  private podcastsSubscription: Subscription | null = null;

  ngOnInit(): void {
    this.loadPodcasts();
  }

  ngOnDestroy(): void {
    if (this.pollingSubscription) {
      this.pollingSubscription.unsubscribe();
    }
    if (this.podcastsSubscription) {
      this.podcastsSubscription.unsubscribe();
    }
  }

  onDocumentSelected(document: any): void {
    this.selectedDocument.set({
      documentId: document.documentId,
      documentName: document.fileName,
    });
    this.generationError.set(null);
    this.generationSuccess.set(false);
  }

  onPromptChange(text: string): void {
    this.prompt.set(text.slice(0, 200));
  }

  onSubmit(): void {
    if (this.isSubmitDisabled()) return;

    const selectedDoc = this.selectedDocument();
    const promptText = this.prompt();

    if (!selectedDoc || !promptText) return;

    // ✅ Step 3: Clear old audio state before new generation
    this.currentAudioUrl.set(null);
    this.currentAudioDuration.set(null);

    this.isGenerating.set(true);
    this.generationError.set(null);
    this.generationSuccess.set(false);
    this.showReloadPrompt.set(false);

    this.podcastService
      .createPodcast({
        documentId: selectedDoc.documentId,
        prompt: promptText,
        voiceId: this.selectedVoiceId(),
      })
      .subscribe({
        next: (response) => {
          // Always stop "Creating..." spinner when we have a response
          this.isGenerating.set(false);

          const podcastId = response?.data?.podcastId;

          if (podcastId) {
            this.currentPodcastId.set(podcastId);

            // Add pending podcast to the list immediately
            const pendingPodcast: Podcast = {
              podcastId,
              documentId: selectedDoc.documentId,
              documentName: selectedDoc.documentName,
              prompt: promptText,
              status: 'PENDING',
              createdAt: new Date().toISOString(),
            };
            this.podcastService.addPodcastToList(pendingPodcast);

            // Start polling for status
            this.startPolling(podcastId);

            // Clear form after successful submission
            this.resetForm();
          } else {
            // Backend responded but without a podcastId → treat as error
            this.generationError.set(
              response?.message ||
                'Unable to start podcast generation. Please try again.',
            );
          }
        },
        error: (err) => {
          console.error('Error creating podcast:', err);
          this.isGenerating.set(false);
          this.generationError.set(
            err?.error?.message ||
              'Failed to generate podcast. Please try again.',
          );
        },
      });
  }

  private startPolling(podcastId: string): void {
    this.pollingInProgress.set(true);

    if (this.pollingSubscription) {
      this.pollingSubscription.unsubscribe();
    }

    this.pollingSubscription = this.podcastService
      .pollPodcastStatus(podcastId, 2000, 300000)
      .subscribe({
        next: (response) => {
          const rawStatus = response?.data?.status ?? '';
          const status = rawStatus.toString().trim().toUpperCase();
          const audioUrl = response?.data?.audioUrl;
          const duration = response?.data?.duration;

          // Always update podcast status on every poll response
          this.podcastService.updatePodcastStatus(
            podcastId,
            status,
            audioUrl,
            duration,
          );

          const isCompletedLike =
            status === 'COMPLETED' || status === 'SUCCESS' || status === 'DONE';
          const isFailedLike =
            status === 'FAILED' || status === 'ERROR' || status === 'CANCELLED';
          const hasAudio = !!audioUrl;

          // Check if generation is complete (by status OR presence of audio URL)
          if (isCompletedLike || isFailedLike || hasAudio) {
            if (hasAudio || isCompletedLike) {
              // ✅ Step 2: Set local audio state (THIS triggers UI update)
              this.currentAudioUrl.set(audioUrl || null);
              this.currentAudioDuration.set(duration || null);

              this.generationSuccess.set(true);
              this.pollingInProgress.set(false);
              this.showReloadPrompt.set(true);

              // Stop polling
              this.pollingSubscription?.unsubscribe();

              // Force UI refresh
              this.cdr.detectChanges();

              // Auto-scroll to newly generated podcast
              setTimeout(() => this.scrollToLatestPodcast(), 500);
            } else {
              this.generationError.set(
                'Podcast generation failed. Please try again.',
              );
              this.pollingInProgress.set(false);
              this.cdr.detectChanges();
            }
          }
        },
        error: (err) => {
          console.error('Error polling podcast status:', err);
          this.generationError.set(
            'Error while generating podcast. Please check back later.',
          );
          this.pollingInProgress.set(false);
          this.cdr.detectChanges();
        },
        complete: () => {
          this.pollingInProgress.set(false);
          this.cdr.detectChanges();
        },
      });
  }

  private loadPodcasts(): void {
    this.isLoadingPodcasts.set(true);
    this.podcastsError.set(null);

    if (this.podcastsSubscription) {
      this.podcastsSubscription.unsubscribe();
    }

    this.podcastsSubscription = this.podcastService
      .getPodcasts(1, 20)
      .subscribe({
        next: (response) => {
          if (response.success) {
            this.isLoadingPodcasts.set(false);

            // Animate podcast cards entry
            setTimeout(() => this.animatePodcastCards(), 100);
          }
        },
        error: (err) => {
          console.error('Error loading podcasts:', err);
          this.podcastsError.set(
            'Failed to load podcasts. Please refresh the page.',
          );
          this.isLoadingPodcasts.set(false);
        },
      });
  }

  private resetForm(): void {
    this.selectedDocument.set(null);
    this.prompt.set('');
    this.currentPodcastId.set(null);
  }

  async previewVoice(): Promise<void> {
    const voiceId = this.selectedVoiceId();
    if (!voiceId) return;

    const voiceName = this.getVoiceName(voiceId);
    const text = `Hi, I am ${voiceName}. Let's learn together.`;

    this.previewLoading.set(true);
    try {
      const url = await this.voiceService.previewVoice(
        voiceId,
        text,
        'podcast',
      );
      this.previewUrl.set(url);
    } catch (err) {
      console.error('Voice preview failed:', err);
    } finally {
      this.previewLoading.set(false);
    }
  }

  private getVoiceName(voiceId: string): string {
    return this.voices.find((voice) => voice.id === voiceId)?.name || voiceId;
  }

  private scrollToLatestPodcast(): void {
    const latestCard = document.querySelector('[data-podcast-latest]');
    if (latestCard) {
      latestCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  private animatePodcastCards(): void {
    const cards = Array.from(
      document.querySelectorAll('[data-podcast-card]'),
    ) as HTMLElement[];
    if (cards.length > 0) {
      animate(
        cards,
        { opacity: [0, 1], y: [20, 0] },
        { duration: 0.5, delay: stagger(0.05), ease: 'easeOut' },
      );
    }
  }

  onPlayPodcast(podcastId: string, audioUrl: string | undefined): void {
    if (!audioUrl) return;

    if (this.playingPodcastId() === podcastId && this.isPlaying()) {
      // Pause current
      void this.audioService.pause();
      this.isPlaying.set(false);
    } else {
      // Stop any currently playing audio
      if (this.playingPodcastId()) {
        void this.audioService.pause();
      }

      // Play new audio
      this.playingPodcastId.set(podcastId);
      this.currentTime.set(0);
      this.totalDuration.set(0);

      // Start playback first so AudioService initializes the element
      void this.audioService.play(audioUrl, false);

      // Then hook up progress / metadata listeners to the active element
      this.setupAudioTracking();

      this.isPlaying.set(true);
    }
  }

  onPausePodcast(): void {
    void this.audioService.pause();
    this.isPlaying.set(false);
  }

  onSeek(event: MouseEvent, podcastDuration: number | undefined): void {
    if (!podcastDuration) return;

    const progressBar = event.currentTarget as HTMLElement;
    const rect = progressBar.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const percentage = clickX / rect.width;
    const seekTime = percentage * podcastDuration;

    // Update audio time via audio service
    const audioElement = this.audioService.getAudioElement();
    if (audioElement) {
      audioElement.currentTime = seekTime;
      this.currentTime.set(seekTime);
    }
  }

  private setupAudioTracking(): void {
    // Get audio element from service and attach event listeners
    const audioElement = this.audioService.getAudioElement();
    if (audioElement) {
      audioElement.ontimeupdate = () => {
        this.currentTime.set(audioElement.currentTime);
        this.totalDuration.set(audioElement.duration || 0);
      };

      audioElement.onended = () => {
        this.isPlaying.set(false);
        this.playingPodcastId.set(null);
        this.currentTime.set(0);
      };

      audioElement.onloadedmetadata = () => {
        this.totalDuration.set(audioElement.duration || 0);
      };
    }
  }

  formatDuration(seconds: number | undefined): string {
    if (!seconds) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  formatDate(dateString: string): string {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }

  reloadPage(): void {
    window.location.reload();
  }
}
