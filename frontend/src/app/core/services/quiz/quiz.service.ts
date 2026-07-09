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
  timeout,
  tap,
} from 'rxjs';
import { OfflineDbService } from '../storage/offline-db.service';

export interface QuizChoice {
  id: string;
  label: string;
  text: string;
  helper?: string;
}

export interface QuizQuestion {
  id: number;
  subject: string;
  topic: string;
  concept: string;
  difficulty: 'Foundation' | 'Core' | 'Challenge';
  stem: string;
  choices: QuizChoice[];
  answer: string;
}

export interface GenerateQuizRequest {
  documentId: string;
  count: number;
  difficulty: 'Foundation' | 'Core' | 'Challenge';
}

export interface GenerateQuizResponse {
  success: boolean;
  data: {
    quizId: string;
    persisted: boolean;
    questions: QuizQuestion[];
    count: number;
    documentId: string;
    documentName: string;
    difficulty: string;
    timestamp: string;
  };
}

export interface QuizSummary {
  quizId: string;
  documentId: string;
  documentName: string;
  difficulty: 'Foundation' | 'Core' | 'Challenge';
  createdAt: string;
}

export interface QuizListResponse {
  success: boolean;
  data: QuizSummary[];
}

export interface QuizDetailResponse {
  success: boolean;
  data: QuizSummary & {
    questions: QuizQuestion[];
    assignedToMe?: boolean;
    completedAt?: string | null;
  };
}

export interface ShareUserResult {
  userId: string;
  email: string;
  userName: string;
  role: 'STUDENT' | 'TEACHER';
}

export interface UserSearchResponse {
  success: boolean;
  data: ShareUserResult[];
}

export interface ShareQuizResponse {
  success: boolean;
  message: string;
  data: {
    quizId: string;
    sharedWith: string[];
  };
}

export interface SharedQuiz {
  quizId: string;
  documentId: string;
  documentName: string;
  sharedBy: string;
  difficulty: QuizSummary['difficulty'];
  createdAt: string;
  assignedAt: string;
  completedAt?: string | null;
}

export interface SharedQuizListResponse {
  success: boolean;
  data: SharedQuiz[];
}

export interface CompleteQuizResponse {
  success: boolean;
  data: {
    quizId: string;
    completedAt: string;
    score: number;
    totalQuestions: number;
  };
}

export interface TeacherQuizProgress {
  quizId: string;
  documentId: string;
  documentName: string;
  difficulty: QuizSummary['difficulty'];
  createdAt: string;
  sharedCount: number;
  completedCount: number;
  totalStudents: number;
  attempts: Array<{
    studentId: string;
    studentName: string;
    studentEmail: string;
    assignedAt: string;
    completedAt: string | null;
    score: number | null;
    totalQuestions: number | null;
  }>;
}

export interface TeacherQuizProgressResponse {
  success: boolean;
  data: TeacherQuizProgress[];
}

@Injectable({
  providedIn: 'root',
})
export class QuizService {
  private apiUri = 'http://localhost:3000/api/v1/users';
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private offlineDb = inject(OfflineDbService);

  generateQuiz(request: GenerateQuizRequest): Observable<GenerateQuizResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http
          .post<GenerateQuizResponse>(`${this.apiUri}/generateQuiz`, request, {
            headers,
          })
          .pipe(
            tap((response) => {
              if (response?.success) {
                void this.offlineDb.cacheGeneratedQuiz(response.data);
              }
            }),
            // timeout(18000), // 60 second timeout for generation
            catchError((error) => {
              console.error('Quiz generation error:', error);
              return throwError(() => error);
            }),
          );
      }),
    );
  }

  getQuizzes(): Observable<QuizListResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http
          .get<QuizListResponse>(`${this.apiUri}/quizzes`, {
            headers,
          })
          .pipe(
            tap((response) => {
              if (response?.success) {
                void this.offlineDb.setQuizList(response.data);
              }
            }),
          );
      }),
      catchError((error) => {
        console.error('Fetch quizzes error:', error);
        return from(this.offlineDb.getQuizList()).pipe(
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

  getQuizById(quizId: string): Observable<QuizDetailResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http
          .get<QuizDetailResponse>(`${this.apiUri}/quizzes/${quizId}`, {
            headers,
          })
          .pipe(
            tap((response) => {
              if (response?.success) {
                void this.offlineDb.setQuizDetail(quizId, response.data);
              }
            }),
          );
      }),
      catchError((error) => {
        console.error('Fetch quiz error:', error);
        return from(this.offlineDb.getQuizDetail(quizId)).pipe(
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

  searchUsers(
    query: string,
    limit = 10,
    role?: 'STUDENT' | 'TEACHER',
  ): Observable<UserSearchResponse> {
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
        if (role) {
          params.set('role', role);
        }

        return this.http.get<UserSearchResponse>(
          `${this.apiUri}/search?${params.toString()}`,
          { headers },
        );
      }),
    );
  }

  shareQuiz(quizId: string, userIds: string[]): Observable<ShareQuizResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http.post<ShareQuizResponse>(
          `${this.apiUri}/quizzes/${quizId}/share`,
          { userIds },
          { headers },
        );
      }),
    );
  }

  getSharedQuizzes(): Observable<SharedQuizListResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http.get<SharedQuizListResponse>(
          `${this.apiUri}/quizzes/shared/with-me`,
          { headers },
        );
      }),
    );
  }

  completeSharedQuiz(
    quizId: string,
    score: number,
    totalQuestions: number,
  ): Observable<CompleteQuizResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http.post<CompleteQuizResponse>(
          `${this.apiUri}/quizzes/${quizId}/complete`,
          { score, totalQuestions },
          { headers },
        );
      }),
    );
  }

  getTeacherQuizProgress(): Observable<TeacherQuizProgressResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        return this.http.get<TeacherQuizProgressResponse>(
          `${this.apiUri}/quizzes/teacher/progress`,
          { headers },
        );
      }),
    );
  }
}
