import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom, switchMap } from 'rxjs';

interface VoicePreviewResponse {
  audioUrl: string;
}

@Injectable({ providedIn: 'root' })
export class VoiceService {
  private apiUri = 'http://localhost:3000/api/v1/users';
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  async previewVoice(
    voiceId: string,
    text: string,
    source: 'diagram' | 'podcast',
  ): Promise<string> {
    return firstValueFrom(
      this.auth.getAccessTokenSilently().pipe(
        switchMap((token) => {
          const headers = new HttpHeaders({
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          });

          return this.http.post<VoicePreviewResponse>(
            `${this.apiUri}/tts/preview`,
            { voiceId, text, source },
            { headers },
          );
        }),
      ),
    ).then((response) => response.audioUrl);
  }
}
