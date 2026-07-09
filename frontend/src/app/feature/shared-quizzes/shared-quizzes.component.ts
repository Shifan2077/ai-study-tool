import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import {
  LucideAngularModule,
  CircleHelp,
  Loader2,
  AlertCircle,
} from 'lucide-angular';
import { QuizService, SharedQuiz } from '../../core/services/quiz/quiz.service';

@Component({
  selector: 'app-shared-quizzes',
  standalone: true,
  imports: [CommonModule, RouterModule, LucideAngularModule],
  templateUrl: './shared-quizzes.component.html',
})
export class SharedQuizzesComponent implements OnInit {
  readonly CircleHelp = CircleHelp;
  readonly Loader2 = Loader2;
  readonly AlertCircle = AlertCircle;

  private quizService = inject(QuizService);

  readonly quizzes = signal<SharedQuiz[]>([]);
  readonly isLoading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.loadSharedQuizzes();
  }

  loadSharedQuizzes(): void {
    this.isLoading.set(true);
    this.error.set(null);

    this.quizService.getSharedQuizzes().subscribe({
      next: (response) => {
        this.isLoading.set(false);
        if (response.success) {
          this.quizzes.set(response.data || []);
        } else {
          this.error.set('Failed to load shared quizzes.');
        }
      },
      error: (err: any) => {
        this.isLoading.set(false);
        this.error.set(err?.error?.message || 'Failed to load shared quizzes.');
      },
    });
  }
}
