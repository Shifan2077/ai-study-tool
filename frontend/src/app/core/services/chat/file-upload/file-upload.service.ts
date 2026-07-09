import {
  HttpClient,
  HttpEventType,
  HttpRequest,
  HttpHeaders,
} from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import {
  catchError,
  map,
  Observable,
  switchMap,
  throwError,
  timeout,
  filter,
} from 'rxjs';

export interface FileUploadResponse {
  success: boolean;
  message: string;
  data: {
    fileName: string;
    originalName: string;
    uploadedAt: Date;
    fileUrl: string;
    status: string;
    documentId: string;
  };
}

export interface UploadProgress {
  type: 'progress' | 'complete';
  progress?: number;
  response?: FileUploadResponse;
}

@Injectable({
  providedIn: 'root',
})
export class FileUploadService {
  private uploadApiUri = 'http://localhost:3000/api';

  http = inject(HttpClient);
  auth = inject(AuthService);

  uploadPDF(file: File): Observable<FileUploadResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('fileName', file.name);

    console.log('Sending file to:', `${this.uploadApiUri}/v1/users/uploadDoc`);

    // Get access token and attach it to the request
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        // Create HttpHeaders with Authorization
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
        });

        // Create a POST request with Authorization header
        const req = new HttpRequest(
          'POST',
          `${this.uploadApiUri}/v1/users/uploadDoc`,
          formData,
          {
            headers: headers,
          },
        );

        return this.http.request<FileUploadResponse>(req).pipe(
          filter((event) => event.type === HttpEventType.Response),
          map((event) => (event as any).body as FileUploadResponse),
          // timeout(120000), // 60 second timeout
          catchError((error) => {
            console.error('Upload service error:', error);

            if (error.name === 'TimeoutError') {
              return throwError(() => ({
                ...error,
                message:
                  'Upload timeout - file too large or connection too slow',
              }));
            }

            return throwError(() => error);
          }),
        );
      }),
    );
  }

  // Optional: Method with progress tracking
  uploadPDFWithProgress(file: File): Observable<UploadProgress> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('fileName', file.name);

    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) => {
        // Create HttpHeaders with Authorization
        const headers = new HttpHeaders({
          Authorization: `Bearer ${token}`,
        });

        const uploadReq = new HttpRequest(
          'POST',
          `${this.uploadApiUri}/v1/users/uploadDoc`,
          formData,
          {
            reportProgress: true,
            headers: headers,
          },
        );

        return this.http.request<FileUploadResponse>(uploadReq).pipe(
          timeout(60000),
          map((event) => {
            switch (event.type) {
              case HttpEventType.UploadProgress:
                const progress = event.total
                  ? Math.round((100 * event.loaded) / event.total)
                  : 0;
                return { type: 'progress' as const, progress };

              case HttpEventType.Response:
                return {
                  type: 'complete' as const,
                  response: (event as any).body as FileUploadResponse,
                };

              default:
                return { type: 'progress' as const, progress: 0 };
            }
          }),
          catchError((error) => {
            console.error('Upload service error:', error);
            return throwError(() => error);
          }),
        );
      }),
    );
  }
}
