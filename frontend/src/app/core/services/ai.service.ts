import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom, switchMap } from 'rxjs';

export interface DiagramNode {
  label: string;
  explanation: string;
}

export interface AiDiagramResponse {
  diagramId?: string;
  topic?: string;
  voiceId?: string;
  mermaid: string;
  nodes: DiagramNode[];
  audioMap: Record<string, string>;
}

export interface DiagramSummary {
  diagramId: string;
  topic: string | null;
  documentName: string | null;
  createdAt: string;
}

interface DiagramListResponse {
  success: boolean;
  data: {
    diagrams: DiagramSummary[];
    hasMore: boolean;
  };
}

export interface DiagramContentResponse {
  diagramId: string;
  topic: string;
  voiceId: string;
  mermaid: string;
  nodes: DiagramNode[];
  audioMap: Record<string, string>;
}

@Injectable({ providedIn: 'root' })
export class AiService {
  private diagramApiUri = 'http://localhost:3000/api/v1';
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  async generateDiagram(
    theory: string,
    voiceId: string,
    documentId?: string,
  ): Promise<AiDiagramResponse> {
    const body: any = { query: theory, voiceId };
    if (documentId) {
      body.documentId = documentId;
    }

    return firstValueFrom(
      this.auth.getAccessTokenSilently().pipe(
        switchMap((token) => {
          const headers = new HttpHeaders({
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          });

          return this.http.post<AiDiagramResponse>(
            `${this.diagramApiUri}/users/diagram/create`,
            body,
            { headers },
          );
        }),
      ),
    );
  }

  async listDiagrams(page = 1, limit = 20): Promise<DiagramSummary[]> {
    return firstValueFrom(
      this.auth.getAccessTokenSilently().pipe(
        switchMap((token) => {
          const headers = new HttpHeaders({
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          });

          return this.http.get<DiagramListResponse>(
            `${this.diagramApiUri}/users/diagrams?page=${page}&limit=${limit}`,
            { headers },
          );
        }),
      ),
    ).then((response) => response.data.diagrams);
  }

  async getDiagramContent(diagramId: string): Promise<DiagramContentResponse> {
    return firstValueFrom(
      this.auth.getAccessTokenSilently().pipe(
        switchMap((token) => {
          const headers = new HttpHeaders({
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          });

          return this.http.get<DiagramContentResponse>(
            `${this.diagramApiUri}/users/diagrams/${diagramId}/content`,
            { headers },
          );
        }),
      ),
    );
  }
}
