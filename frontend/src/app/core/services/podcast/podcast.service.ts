import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import {
  catchError,
  Observable,
  switchMap,
  throwError,
  tap,
  interval,
  takeUntil,
  Subject,
} from 'rxjs';

export interface CreatePodcastRequest {
  documentId: string;
  prompt: string;
  voiceId: string;
}

export interface CreatePodcastResponse {
  success: boolean;
  message: string;
  data: {
    podcastId: string;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    documentId: string;
  };
}

export interface PodcastStatusResponse {
  success: boolean;
  data: {
    podcastId: string;
    status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    audioUrl?: string;
    duration?: number;
    createdAt: string;
    voiceId?: string | null;
  };
}

export interface Podcast {
  podcastId: string;
  documentId: string;
  documentName: string;
  prompt?: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  audioUrl?: string;
  duration?: number;
  createdAt: string;
  voiceId?: string | null;
}

export interface PodcastListResponse {
  success: boolean;
  data: {
    podcasts: Podcast[];
    hasMore: boolean;
    page: number;
    limit: number;
  };
}

@Injectable({
  providedIn: 'root',
})
export class PodcastService {
  private apiUri = 'http://localhost:3000/api/v1/users';
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  // Signal-based state management for podcasts
  podcasts = signal<Podcast[]>([]);
  isLoading = signal(false);

  createPodcast(
    request: CreatePodcastRequest,
  ): Observable<CreatePodcastResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http.post<CreatePodcastResponse>(
          `${this.apiUri}/podcasts`,
          request,
          { headers },
        );
      }),
      catchError((error) => {
        console.error('Podcast creation error:', error);
        return throwError(() => error);
      }),
    );
  }

  getPodcastStatus(podcastId: string): Observable<PodcastStatusResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http.get<PodcastStatusResponse>(
          `${this.apiUri}/podcasts/${podcastId}/status`,
          { headers },
        );
      }),
      catchError((error) => {
        console.error('Podcast status fetch error:', error);
        return throwError(() => error);
      }),
    );
  }

  getPodcasts(
    page: number = 1,
    limit: number = 10,
  ): Observable<PodcastListResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http.get<PodcastListResponse>(`${this.apiUri}/podcasts`, {
          headers,
          params: { page: page.toString(), limit: limit.toString() },
        });
      }),
      tap((response) => {
        if (response?.success) {
          this.podcasts.set(response.data.podcasts);
        }
      }),
      catchError((error) => {
        console.error('Fetch podcasts error:', error);
        return throwError(() => error);
      }),
    );
  }

  // Poll podcast status until completion or failure
  pollPodcastStatus(
    podcastId: string,
    intervalMs: number = 2000,
    maxDuration: number = 300000,
  ): Observable<PodcastStatusResponse> {
    const stop$ = new Subject<void>();
    const startTime = Date.now();

    // Create an observable that emits immediately and then at intervals
    return new Observable<number>((observer) => {
      observer.next(0); // Emit immediately
      const id = setInterval(() => observer.next(0), intervalMs);
      return () => clearInterval(id);
    }).pipe(
      switchMap(() => {
        const elapsedTime = Date.now() - startTime;
        if (elapsedTime > maxDuration) {
          stop$.next();
          return throwError(() => new Error('Polling timeout exceeded'));
        }
        return this.getPodcastStatus(podcastId);
      }),
      tap((response) => {
        if (
          response.data.status === 'COMPLETED' ||
          response.data.status === 'FAILED'
        ) {
          stop$.next();
        }
      }),
      takeUntil(stop$),
      catchError((error) => {
        console.error('Podcast polling error:', error);
        return throwError(() => error);
      }),
    );
  }

  addPodcastToList(podcast: Podcast): void {
    this.podcasts.update((current) => [podcast, ...current]);
  }

  updatePodcastStatus(
    podcastId: string,
    status: string,
    audioUrl?: string,
    duration?: number,
  ): void {
    // Normalize status to expected enum values (handles backend case changes)
    const normalizedStatus = (status || '')
      .toUpperCase()
      .trim() as Podcast['status'];

    const validStatuses: Podcast['status'][] = [
      'PENDING',
      'PROCESSING',
      'COMPLETED',
      'FAILED',
    ];
    const finalStatus = validStatuses.includes(normalizedStatus)
      ? normalizedStatus
      : (status as Podcast['status']);

    this.podcasts.update((current) =>
      current.map((p) => {
        if (p.podcastId === podcastId) {
          return {
            ...p,
            status: finalStatus,
            audioUrl: audioUrl || p.audioUrl,
            duration: duration || p.duration,
          };
        }
        return p;
      }),
    );
  }
}
