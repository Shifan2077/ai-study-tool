import {
  Component,
  EventEmitter,
  Input,
  Output,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import {
  LucideAngularModule,
  AlertCircle,
  Check,
  Loader2,
  Search,
  Share2,
  Users,
  X,
} from 'lucide-angular';
import { animate, stagger } from 'motion';
import {
  FlashcardService,
  ShareUserResult,
  ShareFlashcardResponse,
} from '../../core/services/flashcard/flashcard.service';
import {
  QuizService,
  ShareQuizResponse,
} from '../../core/services/quiz/quiz.service';

@Component({
  selector: 'app-share-resource',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './share-resource.component.html',
})
export class ShareResourceComponent {
  readonly AlertCircle = AlertCircle;
  readonly Check = Check;
  readonly Loader2 = Loader2;
  readonly Search = Search;
  readonly Share2 = Share2;
  readonly Users = Users;
  readonly X = X;

  private flashcardService = inject(FlashcardService);
  private quizService = inject(QuizService);

  @Input({ required: true }) resourceType: 'flashcard' | 'quiz' = 'flashcard';
  @Input() resourceId: string | null = null;
  @Input() title = 'Share';
  @Input() isOpen = false;

  @Output() closed = new EventEmitter<void>();
  @Output() shared = new EventEmitter<void>();

  readonly query = signal('');
  readonly results = signal<ShareUserResult[]>([]);
  readonly selectedUsers = signal<ShareUserResult[]>([]);
  readonly isSearching = signal(false);
  readonly isSharing = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);

  readonly selectedCount = computed(() => this.selectedUsers().length);

  private searchTimeout?: ReturnType<typeof setTimeout>;

  private readonly searchEffect = effect(() => {
    const query = this.query().trim();

    if (this.searchTimeout) {
      clearTimeout(this.searchTimeout);
    }

    if (query.length < 2) {
      this.results.set([]);
      this.isSearching.set(false);
      return;
    }

    this.searchTimeout = setTimeout(() => {
      this.fetchUsers(query);
    }, 300);
  });

  private readonly resultsAnimation = effect(() => {
    const total = this.results().length;
    if (total === 0) return;

    requestAnimationFrame(() => {
      animate(
        '.share-result-item',
        { opacity: [0, 1], y: [6, 0] },
        { duration: 0.25, delay: stagger(0.03), ease: 'easeOut' },
      );
    });
  });

  onQueryChange(value: string): void {
    this.query.set(value);
    this.error.set(null);
    this.success.set(null);
  }

  toggleUser(user: ShareUserResult): void {
    const current = this.selectedUsers();
    const exists = current.some((item) => item.userId === user.userId);
    if (exists) {
      this.selectedUsers.set(
        current.filter((item) => item.userId !== user.userId),
      );
    } else {
      this.selectedUsers.set([...current, user]);
    }
  }

  removeUser(userId: string): void {
    this.selectedUsers.set(
      this.selectedUsers().filter((item) => item.userId !== userId),
    );
  }

  clearSelection(): void {
    this.selectedUsers.set([]);
  }

  share(): void {
    const resourceId = this.resourceId;
    const selected = this.selectedUsers();

    if (!resourceId) {
      this.error.set('Please select a resource to share.');
      return;
    }

    if (selected.length === 0) {
      this.error.set('Pick at least one user to share with.');
      return;
    }

    this.isSharing.set(true);
    this.error.set(null);
    this.success.set(null);

    const userIds = selected.map((item) => item.userId);

    const request$ = (
      this.resourceType === 'flashcard'
        ? this.flashcardService.shareDeck(resourceId, userIds)
        : this.quizService.shareQuiz(resourceId, userIds)
    ) as Observable<ShareFlashcardResponse | ShareQuizResponse>;

    request$.subscribe({
      next: (response: ShareFlashcardResponse | ShareQuizResponse) => {
        this.isSharing.set(false);
        if (response.success) {
          this.success.set(response.message);
          this.selectedUsers.set([]);
          this.query.set('');
          this.results.set([]);
          this.shared.emit();
        } else {
          this.error.set('Sharing failed. Please try again.');
        }
      },
      error: (err: any) => {
        this.isSharing.set(false);
        this.error.set(
          err?.error?.message || 'Sharing failed. Please try again.',
        );
      },
    });
  }

  close(): void {
    this.query.set('');
    this.results.set([]);
    this.selectedUsers.set([]);
    this.error.set(null);
    this.success.set(null);
    this.closed.emit();
  }

  isSelected(userId: string): boolean {
    return this.selectedUsers().some((item) => item.userId === userId);
  }

  private fetchUsers(query: string): void {
    this.isSearching.set(true);
    const request$ =
      this.resourceType === 'flashcard'
        ? this.flashcardService.searchUsers(query)
        : this.quizService.searchUsers(query, 10, 'STUDENT');

    request$.subscribe({
      next: (response) => {
        this.isSearching.set(false);
        if (response.success) {
          this.results.set(response.data || []);
        } else {
          this.results.set([]);
          this.error.set('No users matched your search.');
        }
      },
      error: (err: any) => {
        this.isSearching.set(false);
        this.results.set([]);
        this.error.set(
          err?.error?.message || 'Search failed. Please try again.',
        );
      },
    });
  }
}
