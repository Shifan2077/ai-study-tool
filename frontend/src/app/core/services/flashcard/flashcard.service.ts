import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import {
  catchError,
  from,
  Observable,
  of,
  switchMap,
  throwError,
  tap,
} from 'rxjs';
import { OfflineDbService } from '../storage/offline-db.service';

export interface Flashcard {
  id: number;
  deck: string;
  subject: string;
  question: string;
  answer: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
}

export interface GenerateFlashcardsRequest {
  documentId: string;
  count: number;
}

export interface GenerateFlashcardsResponse {
  success: boolean;
  data: {
    flashcards: Flashcard[];
    count: number;
    documentId: string;
    documentName: string;
    difficulty: string;
    timestamp: string;
  };
}

export interface FlashcardDeckSummary {
  deckId: string;
  documentId: string;
  documentName: string;
  difficulty: string;
  createdAt: string;
}

export interface FlashcardDeckListResponse {
  success: boolean;
  data: FlashcardDeckSummary[];
}

export interface FlashcardDeckDetailResponse {
  success: boolean;
  data: FlashcardDeckSummary & {
    flashcards?: Flashcard[];
  };
}

export interface ShareUserResult {
  userId: string;
  email: string;
  userName: string;
}

export interface UserSearchResponse {
  success: boolean;
  data: ShareUserResult[];
}

export interface ShareFlashcardResponse {
  success: boolean;
  message: string;
  data: {
    deckId: string;
    sharedWith: string[];
  };
}

export interface SharedFlashcardDeck {
  deckId: string;
  documentId: string;
  documentName: string;
  sharedBy: string;
  difficulty: string;
  createdAt: string;
}

export interface SharedFlashcardDeckListResponse {
  success: boolean;
  data: SharedFlashcardDeck[];
}

@Injectable({
  providedIn: 'root',
})
export class FlashcardService {
  private apiUri = 'http://localhost:3000/api/v1/users';
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private offlineDb = inject(OfflineDbService);

  generateFlashcards(
    request: GenerateFlashcardsRequest,
  ): Observable<GenerateFlashcardsResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http
          .post<GenerateFlashcardsResponse>(
            `${this.apiUri}/generateFlashcards`,
            request,
            { headers },
          )
          .pipe(
            tap((response) => {
              if (response?.success) {
                void this.offlineDb.cacheGeneratedDeck(response.data);
              }
            }),
            // timeout(60000), // 60 second timeout for generation
            catchError((error) => {
              console.error('Flashcard generation error:', error);
              return throwError(() => error);
            }),
          );
      }),
    );
  }

  getFlashcardDecks(): Observable<FlashcardDeckListResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http
          .get<FlashcardDeckListResponse>(`${this.apiUri}/flashcards`, {
            headers,
          })
          .pipe(
            tap((response) => {
              if (response?.success) {
                void this.offlineDb.setFlashcardDeckList(response.data);
              }
            }),
          );
      }),
      catchError((error) => {
        console.error('Fetch flashcard decks error:', error);
        return from(this.offlineDb.getFlashcardDeckList()).pipe(
          switchMap((cached) => {
            if (cached?.length) {
              return of({ success: true, data: cached });
            }
            return throwError(() => error);
          }),
        );
      }),
    );
  }

  getFlashcardDeckById(
    deckId: string,
  ): Observable<FlashcardDeckDetailResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http
          .get<FlashcardDeckDetailResponse>(
            `${this.apiUri}/flashcards/${deckId}`,
            { headers },
          )
          .pipe(
            tap((response) => {
              if (response?.success) {
                void this.offlineDb.setFlashcardDeckDetail(deckId, response.data);
              }
            }),
          );
      }),
      catchError((error) => {
        console.error('Fetch flashcard deck error:', error);
        return from(this.offlineDb.getFlashcardDeckDetail(deckId)).pipe(
          switchMap((cached) => {
            if (cached) {
              return of({ success: true, data: cached });
            }
            return throwError(() => error);
          }),
        );
      }),
    );
  }

  searchUsers(query: string, limit = 10): Observable<UserSearchResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        const params = new URLSearchParams({
          query,
          limit: String(limit),
        });

        return this.http.get<UserSearchResponse>(
          `${this.apiUri}/search?${params.toString()}`,
          { headers },
        );
      }),
    );
  }

  shareDeck(
    deckId: string,
    userIds: string[],
  ): Observable<ShareFlashcardResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http.post<ShareFlashcardResponse>(
          `${this.apiUri}/flashcards/${deckId}/share`,
          { userIds },
          { headers },
        );
      }),
    );
  }

  getSharedDecks(): Observable<SharedFlashcardDeckListResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http.get<SharedFlashcardDeckListResponse>(
          `${this.apiUri}/flashcards/shared/with-me`,
          { headers },
        );
      }),
    );
  }
}
