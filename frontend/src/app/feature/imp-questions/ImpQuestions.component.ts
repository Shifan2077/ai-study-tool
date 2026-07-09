import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient} from '@angular/common/http';

import { NgIf } from '@angular/common';

@Component({
  selector: 'app-imp-questions',
  standalone: true,
  imports: [CommonModule ],
  templateUrl: './ImpQuestions.component.html',
})
export class ImpQuestionsComponent {
  uploadedFiles: File[] = [];
  importantQuestions: string[] = [];
  loading = false;

  constructor(private http: HttpClient) {}

  // triggered when files are selected
  onFileSelected(event: any) {
    this.uploadedFiles = Array.from(event.target.files);
    if (this.uploadedFiles.length > 0) {
      this.uploadFiles();
    }
  }

  // sends PDFs to FastAPI backend
  uploadFiles() {
    const formData = new FormData();
    this.uploadedFiles.forEach((file) => formData.append('files', file));

    this.loading = true;
    this.http.post<any>('http://127.0.0.1:8000/analyze', formData).subscribe({
      next: (res) => {
        this.loading = false;
        this.importantQuestions = res.questions || [];
      },
      error: (err) => {
        this.loading = false;
        console.error('Error uploading files:', err);
      },
    });
  }
}
