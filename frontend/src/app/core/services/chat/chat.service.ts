// Chat Service - handles API communication
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { catchError, Observable, switchMap, throwError, timeout } from 'rxjs';

export interface ChatMessage {
  id: string;
  content: string;
  role: 'user' | 'assistant';
  timestamp: Date;
}

export interface ChatRequest {
  query: string;
  pageNumber?: number;
  documentId?: string;
}

export interface ChatResponse {
  success: string;
  data: {
    question: string;
    answer: string;
    mode: string;
    filters: {
      pageNumber: number;
    };
    timestamp: Date;
  };
}

@Injectable({
  providedIn: 'root',
})
export class ChatService {
  private chatApiUri = 'http://localhost:3000/api';
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  sendMessage(query: string, documentId?: string): Observable<ChatResponse> {
    const chatRequest: any = { userQuestion: query };

    if (documentId) {
      chatRequest.documentId = documentId;
    }

    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http
          .post<ChatResponse>(
            `${this.chatApiUri}/v1/users/askRAG`,
            chatRequest,
            { headers },
          )
          .pipe(
            // timeout(30000), // 30 second timeout
            catchError((error) => {
              console.error('Chat API error:', error);
              return throwError(() => error);
            }),
          );
      }),
    );
  }
}
