import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '@auth0/auth0-angular';
import {
  Observable,
  switchMap,
  catchError,
  throwError,
  firstValueFrom,
} from 'rxjs';

export interface DiagramRequest {
  documentId: string;
  prompt: string;
  topK?: number;
}

export interface DiagramResponse {
  success: boolean;
  data: {
    diagramId: string;
    mermaidCode: string;
    summary: string;
    sourceChunks: string;
    createdAt: string;
  };
}

export interface DiagramListItem {
  diagramId: string;
  documentName: string | null;
  createdAt: Date;
}

export interface DiagramListResponse {
  success: boolean;
  data: {
    diagrams: Array<{
      diagramId: string;
      documentName: string | null;
      createdAt: Date;
    }>;
    hasMore: boolean;
  };
}

export interface DiagramDetail {
  diagramId: string;
  mermaidCode: string;
  summary: string;
  documentName: string;
  createdAt: string;
}

export interface DiagramDetailResponse {
  success: boolean;
  data: DiagramDetail;
}

@Injectable({
  providedIn: 'root',
})
export class DiagramService {
  private apiUri = 'http://localhost:3000/api/v1/users';
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  // Signals for diagram list
  readonly diagramsList = signal<DiagramListItem[]>([]);
  readonly diagramsLoading = signal(false);
  readonly hasMoreDiagrams = signal(true);
  private loadedPages = new Set<number>();
  private diagramCache = new Map<string, DiagramDetail>();

  generateDiagram(request: DiagramRequest): Observable<DiagramResponse> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        });

        const payload: DiagramRequest = {
          documentId: request.documentId,
          prompt: request.prompt,
          topK: request.topK || 5,
        };

        return this.http.post<DiagramResponse>(
          `${this.apiUri}/diagram/generate-from-document`,
          payload,
          { headers },
        );
      }),
      catchError((error) => {
        console.error('Diagram generation error:', error);
        return throwError(() => error);
      }),
    );
  }

  async fetchDiagrams(page: number, limit: number = 10): Promise<void> {
    // Prevent duplicate page fetches
    if (this.loadedPages.has(page)) {
      return;
    }

    this.diagramsLoading.set(true);

    try {
      const token = await firstValueFrom(this.auth.getAccessTokenSilently());
      const headers = new HttpHeaders({
        Authorization: `Bearer ${token}`,
      });

      const response = await firstValueFrom(
        this.http.get<DiagramListResponse>(
          `${this.apiUri}/diagrams?page=${page}&limit=${limit}`,
          { headers },
        ),
      );

      if (response.success) {
        const currentDiagrams = this.diagramsList();
        const newDiagrams = response.data.diagrams.map((diagram) => ({
          ...diagram,
          createdAt: new Date(diagram.createdAt),
        }));

        this.diagramsList.set([...currentDiagrams, ...newDiagrams]);
        this.hasMoreDiagrams.set(response.data.hasMore);
        this.loadedPages.add(page);
      }
    } catch (error) {
      console.error('Error fetching diagrams:', error);
      throw error;
    } finally {
      this.diagramsLoading.set(false);
    }
  }

  async getDiagramById(diagramId: string): Promise<DiagramDetail> {
    // Check cache first
    if (this.diagramCache.has(diagramId)) {
      return this.diagramCache.get(diagramId)!;
    }

    try {
      const token = await firstValueFrom(this.auth.getAccessTokenSilently());
      const headers = new HttpHeaders({
        Authorization: `Bearer ${token}`,
      });

      const response = await firstValueFrom(
        this.http.get<DiagramDetailResponse>(
          `${this.apiUri}/diagrams/${diagramId}`,
          { headers },
        ),
      );

      if (response.success) {
        this.diagramCache.set(diagramId, response.data);
        return response.data;
      }

      throw new Error('Failed to fetch diagram details');
    } catch (error) {
      console.error('Error fetching diagram by ID:', error);
      throw error;
    }
  }

  resetDiagramsList(): void {
    this.diagramsList.set([]);
    this.hasMoreDiagrams.set(true);
    this.loadedPages.clear();
  }
}
