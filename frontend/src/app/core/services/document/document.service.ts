import { Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom } from 'rxjs';

export interface DocumentInfo {
  documentId: string;
  fileName: string;
  uploadedAt: Date;
}

export interface DocumentListItem {
  documentId: string;
  fileName: string;
  uploadedAt: Date;
}

export interface DocumentListResponse {
  success: boolean;
  data: {
    documents: Array<{
      documentId: string;
      fileName: string;
      uploadedAt: Date;
    }>;
    hasMore: boolean;
  };
}

@Injectable({
  providedIn: 'root',
})
export class DocumentService {
  private readonly STORAGE_KEY = 'ai-study-tool-current-document';
  private readonly apiUri = 'http://localhost:3000/api/v1/users';
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  // Signal to hold current document info
  private currentDocument = signal<DocumentInfo | null>(this.loadFromStorage());

  // Public computed signal for reading
  readonly document = computed(() => this.currentDocument());
  readonly documentId = computed(() => this.currentDocument()?.documentId);
  readonly hasDocument = computed(() => !!this.currentDocument());

  // Signals for document list
  readonly documentsList = signal<DocumentListItem[]>([]);
  readonly documentsLoading = signal(false);
  readonly hasMoreDocuments = signal(true);
  private loadedPages = new Set<number>();

  constructor() {
    // Load from localStorage on init
    this.currentDocument.set(this.loadFromStorage());
  }

  setDocument(documentId: string, fileName: string, uploadedAt?: Date): void {
    const docInfo: DocumentInfo = {
      documentId,
      fileName,
      uploadedAt: uploadedAt || new Date(),
    };

    this.currentDocument.set(docInfo);
    this.saveToStorage(docInfo);
  }

  clearDocument(): void {
    this.currentDocument.set(null);
    localStorage.removeItem(this.STORAGE_KEY);
  }

  private loadFromStorage(): DocumentInfo | null {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        // Convert uploadedAt back to Date object
        parsed.uploadedAt = new Date(parsed.uploadedAt);
        return parsed;
      }
    } catch (error) {
      console.error('Error loading document from storage:', error);
    }
    return null;
  }

  private saveToStorage(docInfo: DocumentInfo): void {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(docInfo));
    } catch (error) {
      console.error('Error saving document to storage:', error);
    }
  }

  async fetchDocuments(page: number, limit: number = 10): Promise<void> {
    // Prevent duplicate page fetches
    if (this.loadedPages.has(page)) {
      return;
    }

    this.documentsLoading.set(true);

    try {
      const token = await firstValueFrom(this.auth.getAccessTokenSilently());
      const headers = new HttpHeaders({
        Authorization: `Bearer ${token}`,
      });

      const response = await firstValueFrom(
        this.http.get<DocumentListResponse>(
          `${this.apiUri}/documents?page=${page}&limit=${limit}`,
          { headers },
        ),
      );

      if (response.success) {
        const currentDocs = this.documentsList();
        const newDocs = response.data.documents.map((doc) => ({
          ...doc,
          uploadedAt: new Date(doc.uploadedAt),
        }));

        this.documentsList.set([...currentDocs, ...newDocs]);
        this.hasMoreDocuments.set(response.data.hasMore);
        this.loadedPages.add(page);
      }
    } catch (error) {
      console.error('Error fetching documents:', error);
      throw error;
    } finally {
      this.documentsLoading.set(false);
    }
  }

  resetDocumentsList(): void {
    this.documentsList.set([]);
    this.hasMoreDocuments.set(true);
    this.loadedPages.clear();
  }
}
