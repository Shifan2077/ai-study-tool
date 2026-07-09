import { CommonModule, DatePipe } from '@angular/common';
import { Component, DOCUMENT, OnInit, computed, inject, signal } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { Router } from '@angular/router';
import { DocumentService } from '../../core/services/document/document.service';
import { FlashcardService } from '../../core/services/flashcard/flashcard.service';
import {
  QuizService,
  TeacherQuizProgress,
} from '../../core/services/quiz/quiz.service';
import {
  TeacherStudent,
  UserService,
} from '../../core/services/user.service';

interface Upload {
  id: string;
  name: string;
  type: 'pdf' | 'ppt';
  uploadDate: Date;
}

@Component({
  selector: 'app-dashboard',
  imports: [CommonModule, DatePipe],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit {
  auth = inject(AuthService);
  document = inject(DOCUMENT);
  private router = inject(Router);
  private documentService = inject(DocumentService);
  private flashcardService = inject(FlashcardService);
  private quizService = inject(QuizService);
  readonly userService = inject(UserService);

  recentUploads: Upload[] = [];
  isLoadingUploads = false;
  uploadsError: string | null = null;

  flashcardDecksCount = 0;
  quizCount = 0;
  readonly teacherQuizProgress = signal<TeacherQuizProgress[]>([]);
  readonly isLoadingTeacherProgress = signal(false);
  readonly teacherProgressError = signal<string | null>(null);
  readonly teacherStudents = signal<TeacherStudent[]>([]);
  readonly availableStudents = signal<TeacherStudent[]>([]);
  readonly rosterSearchQuery = signal('');
  readonly rosterError = signal<string | null>(null);
  readonly rosterMessage = signal<string | null>(null);
  readonly isLoadingRoster = signal(false);
  readonly isSearchingRoster = signal(false);
  readonly isSavingRoster = signal(false);

  readonly currentUser = computed(() => this.userService.currentUser());
  readonly isTeacher = computed(
    () => this.currentUser()?.role === 'TEACHER',
  );
  readonly teacherAssignmentCount = computed(() =>
    this.teacherQuizProgress().reduce((total, quiz) => total + quiz.sharedCount, 0),
  );
  readonly teacherCompletedCount = computed(() =>
    this.teacherQuizProgress().reduce(
      (total, quiz) => total + quiz.completedCount,
      0,
    ),
  );
  readonly totalStudents = computed(
    () => this.teacherStudents().length,
  );

  get flashcardsProgress(): number {
    return this.flashcardDecksCount > 0 ? 100 : 0;
  }

  get quizzesProgress(): number {
    return this.quizCount > 0 ? 100 : 0;
  }

  ngOnInit(): void {
    if (!this.userService.currentUser()) {
      void this.userService.loadCurrentUser().then(() => this.loadDashboard());
      return;
    }

    this.loadDashboard();
  }

  private loadDashboard(): void {
    if (this.isTeacher()) {
      void this.loadTeacherStudents();
      this.loadTeacherQuizProgress();
      return;
    }

    void this.loadRecentUploads();
    this.loadFlashcardCount();
    this.loadQuizCount();
  }

  private async loadRecentUploads(): Promise<void> {
    this.isLoadingUploads = true;
    this.uploadsError = null;

    try {
      this.documentService.resetDocumentsList();
      await this.documentService.fetchDocuments(1, 6);
      const docs = [...this.documentService.documentsList()]
        .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
        .slice(0, 3);

      this.recentUploads = docs.map((doc) => ({
        id: doc.documentId,
        name: doc.fileName,
        type: this.getFileType(doc.fileName),
        uploadDate: doc.uploadedAt,
      }));
    } catch (error) {
      console.error('Error loading recent uploads:', error);
      this.uploadsError = 'Failed to load recent uploads.';
      this.recentUploads = [];
    } finally {
      this.isLoadingUploads = false;
    }
  }

  private getFileType(fileName: string): Upload['type'] {
    const lower = fileName.toLowerCase();
    if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return 'ppt';
    return 'pdf';
  }

  private loadFlashcardCount(): void {
    this.flashcardService.getFlashcardDecks().subscribe({
      next: (response) => {
        this.flashcardDecksCount = response.success ? response.data.length : 0;
      },
      error: (error) => {
        console.error('Error loading flashcard decks:', error);
        this.flashcardDecksCount = 0;
      },
    });
  }

  private loadQuizCount(): void {
    this.quizService.getQuizzes().subscribe({
      next: (response) => {
        this.quizCount = response.success ? response.data.length : 0;
      },
      error: (error) => {
        console.error('Error loading quizzes:', error);
        this.quizCount = 0;
      },
    });
  }

  private loadTeacherQuizProgress(): void {
    this.isLoadingTeacherProgress.set(true);
    this.teacherProgressError.set(null);

    this.quizService.getTeacherQuizProgress().subscribe({
      next: (response) => {
        this.isLoadingTeacherProgress.set(false);
        this.teacherQuizProgress.set(response.success ? response.data : []);
      },
      error: (error) => {
        console.error('Error loading teacher quiz progress:', error);
        this.isLoadingTeacherProgress.set(false);
        this.teacherProgressError.set(
          error?.error?.message || 'Failed to load teacher quiz progress.',
        );
        this.teacherQuizProgress.set([]);
      },
    });
  }

  async loadTeacherStudents(): Promise<void> {
    this.isLoadingRoster.set(true);
    this.rosterError.set(null);

    const response = await this.userService.getTeacherStudents();
    this.isLoadingRoster.set(false);

    if (response?.success) {
      this.teacherStudents.set(response.data);
      return;
    }

    this.teacherStudents.set([]);
    this.rosterError.set('Failed to load your students.');
  }

  async searchAvailableStudents(query: string): Promise<void> {
    this.rosterSearchQuery.set(query);
    this.rosterMessage.set(null);
    this.rosterError.set(null);

    if (query.trim().length < 2) {
      this.availableStudents.set([]);
      return;
    }

    this.isSearchingRoster.set(true);
    const response = await this.userService.searchAvailableStudents(query.trim());
    this.isSearchingRoster.set(false);

    if (response?.success) {
      this.availableStudents.set(response.data);
      return;
    }

    this.availableStudents.set([]);
    this.rosterError.set('Failed to search available students.');
  }

  async addStudentToRoster(studentId: string): Promise<void> {
    this.isSavingRoster.set(true);
    this.rosterError.set(null);
    this.rosterMessage.set(null);

    const response = await this.userService.addTeacherStudents([studentId]);
    this.isSavingRoster.set(false);

    if (!response?.success) {
      this.rosterError.set('Failed to add student to your roster.');
      return;
    }

    this.rosterMessage.set(response.message);
    this.availableStudents.update((students) =>
      students.filter((student) => student.userId !== studentId),
    );
    await this.loadTeacherStudents();
    this.loadTeacherQuizProgress();
  }

  async removeStudentFromRoster(studentId: string): Promise<void> {
    this.isSavingRoster.set(true);
    this.rosterError.set(null);
    this.rosterMessage.set(null);

    const response = await this.userService.removeTeacherStudent(studentId);
    this.isSavingRoster.set(false);

    if (!response?.success) {
      this.rosterError.set('Failed to remove student from your roster.');
      return;
    }

    this.rosterMessage.set(response.message);
    await this.loadTeacherStudents();
    this.loadTeacherQuizProgress();
  }

  //constructor(private authService: AuthService) {}

  uploadNewFile(): void {
    void this.router.navigateByUrl('/chat');
  }

  generateQuiz(): void {
    void this.router.navigateByUrl('/quizzes');
  }

  askAITutor(): void {
    void this.router.navigateByUrl('/chat');
  }

  // async logOut() {
  //     this.authService.logout()
  //   }
}
