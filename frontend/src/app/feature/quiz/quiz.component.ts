import {
  AfterViewInit,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ShareResourceComponent } from '../../shared/share-resource/share-resource.component';
import { DocumentSelectorComponent } from '../../shared/document-selector/document-selector.component';
import {
  LucideAngularModule,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  CircleHelp,
  GraduationCap,
  Sparkles,
  Loader2,
  AlertCircle,
} from 'lucide-angular';
import { animate, stagger } from 'motion';
import confetti from 'canvas-confetti';
import {
  QuizService,
  QuizQuestion,
  QuizSummary,
} from '../../core/services/quiz/quiz.service';
import { DocumentService } from '../../core/services/document/document.service';
import { UserService } from '../../core/services/user.service';

@Component({
  selector: 'app-quiz-play',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    FormsModule,
    ShareResourceComponent,
    DocumentSelectorComponent,
  ],
  templateUrl: './quiz.component.html',
  styleUrl: './quiz.component.css',
})
export class QuizPlayComponent implements AfterViewInit, OnInit {
  readonly ArrowLeft = ArrowLeft;
  readonly ArrowRight = ArrowRight;
  readonly CheckCircle2 = CheckCircle2;
  readonly Circle = Circle;
  readonly CircleHelp = CircleHelp;
  readonly GraduationCap = GraduationCap;
  readonly Sparkles = Sparkles;
  readonly Loader2 = Loader2;
  readonly AlertCircle = AlertCircle;

  private quizService = inject(QuizService);
  private route = inject(ActivatedRoute);
  readonly documentService = inject(DocumentService);
  readonly userService = inject(UserService);

  readonly questionSet = signal<QuizQuestion[]>([]);
  readonly isLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly quizList = signal<QuizSummary[]>([]);
  readonly isLoadingList = signal(false);
  readonly isLoadingSelection = signal(false);
  readonly listError = signal<string | null>(null);

  readonly isShareOpen = signal(false);
  readonly shareQuizId = signal<string | null>(null);
  readonly shareQuizTitle = signal<string>('');
  readonly activeQuizId = signal<string | null>(null);
  readonly activeQuizAssignedToMe = signal(false);
  readonly activeQuizCompletedAt = signal<string | null>(null);
  readonly isRecordingCompletion = signal(false);

  // Form inputs
  questionCount = 5;
  difficulty: 'Foundation' | 'Core' | 'Challenge' = 'Core';

  readonly currentIndex = signal(0);
  readonly selectedChoices = signal<Record<number, string>>({});
  readonly submitted = signal(false);
  readonly optedIn = signal(false);

  readonly isSelected = computed(() => {
    const activeId = this.currentQuestion().id;
    return this.selectedChoices()[activeId];
  });

  readonly cards = computed(() => this.questionSet());

  readonly currentQuestion = computed(
    () => this.questionSet()[this.currentIndex()] ?? this.questionSet()[0],
  );

  readonly totalQuestions = computed(() => this.questionSet().length);

  readonly progress = computed(() =>
    Math.round(
      (this.attemptedCount() / Math.max(this.totalQuestions(), 1)) * 100,
    ),
  );

  readonly attemptedCount = computed(
    () => Object.keys(this.selectedChoices()).length,
  );

  readonly isFirst = computed(() => this.currentIndex() === 0);
  readonly isLast = computed(
    () => this.currentIndex() === this.totalQuestions() - 1,
  );

  readonly score = computed(() => {
    const selections = this.selectedChoices();
    return this.questionSet().reduce((acc, q) => {
      return acc + (selections[q.id] === q.answer ? 1 : 0);
    }, 0);
  });
  readonly currentUser = computed(() => this.userService.currentUser());
  readonly isTeacher = computed(
    () => this.currentUser()?.role === 'TEACHER',
  );

  private readonly questionChange = effect(() => {
    this.currentIndex();
    queueMicrotask(() => this.animateQuestion());
  });

  ngAfterViewInit(): void {
    this.animateQuestion();
  }

  ngOnInit(): void {
    this.loadQuizList();
    this.route.queryParamMap.subscribe((params) => {
      const sharedQuizId = params.get('sharedQuizId');
      if (sharedQuizId) {
        this.loadQuizById(sharedQuizId);
      }
    });
  }

  selectChoice(choiceId: string): void {
    const activeId = this.currentQuestion().id;
    this.selectedChoices.update((prev) => ({ ...prev, [activeId]: choiceId }));
    this.submitted.set(false);
  }

  isselected(choiceId: string): boolean {
    const activeId = this.currentQuestion().id;
    return this.selectedChoices()[activeId] === choiceId;
  }

  isAnswerCorrect(questionIndex: number): boolean {
    const question = this.questionSet()[questionIndex];
    if (!question) return false;
    const userAnswer = this.selectedChoices()[question.id];
    return userAnswer === question.answer;
  }

  getUserAnswer(questionIndex: number): string {
    const question = this.questionSet()[questionIndex];
    if (!question) return '';
    const userAnswerId = this.selectedChoices()[question.id];
    const selectedChoice = question.choices.find((c) => c.id === userAnswerId);
    return selectedChoice?.text || '';
  }

  goNext(): void {
    if (this.isLast()) return;
    this.currentIndex.update((idx) => idx + 1);
  }

  goPrev(): void {
    if (this.isFirst()) return;
    this.currentIndex.update((idx) => idx - 1);
  }

  submitQuiz(): void {
    this.submitted.set(true);
    this.celebrateScore();
    this.recordAssignedQuizCompletion();
  }

  startSession(): void {
    this.optedIn.set(true);
  }

  loadQuizList(): void {
    this.isLoadingList.set(true);
    this.listError.set(null);

    this.quizService.getQuizzes().subscribe({
      next: (response) => {
        this.isLoadingList.set(false);
        if (response.success) {
          this.quizList.set(response.data);
        } else {
          this.listError.set('Failed to load saved quizzes.');
        }
      },
      error: (err: any) => {
        this.isLoadingList.set(false);
        this.listError.set(
          err?.error?.message || 'Failed to load saved quizzes.',
        );
      },
    });
  }

  loadQuizById(quizId: string): void {
    this.isLoadingSelection.set(true);
    this.error.set(null);

    this.quizService.getQuizById(quizId).subscribe({
      next: (response) => {
        this.isLoadingSelection.set(false);
        if (response.success && response.data.questions.length > 0) {
          this.questionSet.set(response.data.questions);
          this.currentIndex.set(0);
          this.selectedChoices.set({});
          this.submitted.set(false);
          this.optedIn.set(true);
          this.activeQuizId.set(response.data.quizId);
          this.activeQuizAssignedToMe.set(!!response.data.assignedToMe);
          this.activeQuizCompletedAt.set(response.data.completedAt ?? null);
        } else {
          this.error.set('No questions were found for this quiz.');
        }
      },
      error: (err: any) => {
        this.isLoadingSelection.set(false);
        this.error.set(
          err?.error?.message || 'Failed to load quiz. Please try again.',
        );
      },
    });
  }

  openShare(quiz: QuizSummary): void {
    if (!this.isTeacher()) {
      return;
    }
    this.shareQuizId.set(quiz.quizId);
    this.shareQuizTitle.set(quiz.documentName);
    this.isShareOpen.set(true);
  }

  closeShare(): void {
    this.isShareOpen.set(false);
  }

  handleShared(): void {
    this.isShareOpen.set(false);
  }

  generateQuiz(): void {
    const documentId = this.documentService.documentId();

    if (!documentId) {
      this.error.set('Please select a document first');
      return;
    }

    this.isLoading.set(true);
    this.error.set(null);

    this.quizService
      .generateQuiz({
        documentId: documentId,
        count: this.questionCount,
        difficulty: this.difficulty,
      })
      .subscribe({
        next: (response: any) => {
          this.isLoading.set(false);
          if (response.success && response.data.questions.length > 0) {
            this.questionSet.set(response.data.questions);
            this.optedIn.set(true);
            this.activeQuizId.set(response.data.quizId);
            this.activeQuizAssignedToMe.set(false);
            this.activeQuizCompletedAt.set(null);
            this.loadQuizList();
          } else {
            this.error.set('No questions were generated. Please try again.');
          }
        },
        error: (err: any) => {
          this.isLoading.set(false);
          this.error.set(
            err?.error?.message || 'Failed to generate quiz. Please try again.',
          );
        },
      });
  }

  exitSession(): void {
    this.optedIn.set(false);
    this.currentIndex.set(0);
    this.selectedChoices.set({});
    this.submitted.set(false);
    this.activeQuizId.set(null);
    this.activeQuizAssignedToMe.set(false);
    this.activeQuizCompletedAt.set(null);
  }

  difficultyTone(level: QuizQuestion['difficulty']): string {
    switch (level) {
      case 'Foundation':
        return 'badge-info';
      case 'Core':
        return 'badge-primary';
      case 'Challenge':
        return 'badge-warning';
      default:
        return 'badge-primary';
    }
  }

  private animateQuestion(): void {
    requestAnimationFrame(() => {
      animate(
        '.quiz-card',
        { opacity: [0, 1], y: [16, 0] },
        { duration: 0.4, ease: 'easeOut' },
      );

      animate(
        '.choice-pill',
        { opacity: [0, 1], x: [-6, 0] },
        { duration: 0.3, delay: stagger(0.04), ease: 'easeOut' },
      );
    });
  }

  private celebrateScore(): void {
    const percentage = (this.score() / this.totalQuestions()) * 100;
    if (percentage === 100) {
      const duration = 1000;
      const end = Date.now() + duration;
      const colors = ['#10b981', '#3b82f6', '#f59e0b'];
      (function frame() {
        confetti({
          particleCount: 3,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          colors: colors,
        });
        confetti({
          particleCount: 3,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          colors: colors,
        });
        if (Date.now() < end) {
          requestAnimationFrame(frame);
        }
      })();
    }
  }

  private recordAssignedQuizCompletion(): void {
    const quizId = this.activeQuizId();
    if (
      !quizId ||
      !this.activeQuizAssignedToMe() ||
      this.isRecordingCompletion()
    ) {
      return;
    }

    this.isRecordingCompletion.set(true);
    this.quizService
      .completeSharedQuiz(quizId, this.score(), this.totalQuestions())
      .subscribe({
        next: (response) => {
          this.isRecordingCompletion.set(false);
          if (response.success) {
            this.activeQuizCompletedAt.set(response.data.completedAt);
          }
        },
        error: (err: any) => {
          this.isRecordingCompletion.set(false);
          console.error('Error recording assigned quiz completion:', err);
        },
      });
  }
}
