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
  Bookmark,
  BookmarkCheck,
  RotateCw,
  Volume2,
  Sparkles,
  Loader2,
  AlertCircle,
} from 'lucide-angular';
import {
  FlashcardService,
  Flashcard,
  FlashcardDeckSummary,
} from '../../core/services/flashcard/flashcard.service';
import { DocumentService } from '../../core/services/document/document.service';

@Component({
  selector: 'app-flashcard',
  standalone: true,
  imports: [
    CommonModule,
    LucideAngularModule,
    FormsModule,
    ShareResourceComponent,
    DocumentSelectorComponent,
  ],
  templateUrl: './flashcard.component.html',
  styleUrl: './flashcard.component.css',
})
export class FlashcardComponent implements AfterViewInit, OnInit {
  readonly ArrowLeft = ArrowLeft;
  readonly ArrowRight = ArrowRight;
  readonly Bookmark = Bookmark;
  readonly BookmarkCheck = BookmarkCheck;
  readonly RotateCw = RotateCw;
  readonly Volume2 = Volume2;
  readonly Sparkles = Sparkles;
  readonly Loader2 = Loader2;
  readonly AlertCircle = AlertCircle;

  private flashcardService = inject(FlashcardService);
  private route = inject(ActivatedRoute);
  readonly documentService = inject(DocumentService);

  readonly cards = signal<Flashcard[]>([]);
  readonly isLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly deckList = signal<FlashcardDeckSummary[]>([]);
  readonly isLoadingList = signal(false);
  readonly isLoadingSelection = signal(false);
  readonly listError = signal<string | null>(null);

  readonly isShareOpen = signal(false);
  readonly shareDeckId = signal<string | null>(null);
  readonly shareDeckTitle = signal<string>('');

  // Form inputs
  flashcardCount = 5;

  readonly currentIndex = signal(0);
  readonly isFlipped = signal(false);
  readonly bookmarked = signal<Set<number>>(new Set());
  readonly optedIn = signal(false);

  readonly currentCard = computed(
    () => this.cards()[this.currentIndex()] ?? this.cards()[0],
  );

  readonly totalCards = computed(() => this.cards().length);

  readonly progress = computed(() =>
    Math.round(
      ((this.currentIndex() + 1) / Math.max(this.totalCards(), 1)) * 100,
    ),
  );

  readonly isFirst = computed(() => this.currentIndex() === 0);
  readonly isLast = computed(
    () => this.currentIndex() === this.totalCards() - 1,
  );

  readonly isBookmarked = computed(() =>
    this.bookmarked().has(this.currentCard().id),
  );

  readonly difficultyColor = computed(() => {
    switch (this.currentCard().difficulty) {
      case 'Easy':
        return 'badge-success';
      case 'Medium':
        return 'badge-warning';
      case 'Hard':
        return 'badge-error';
      default:
        return 'badge-info';
    }
  });

  private readonly cardChange = effect(() => {
    this.currentIndex();
    this.isFlipped.set(false);
    window.speechSynthesis.cancel();
  });

  ngAfterViewInit(): void {
    this.setupKeyboardShortcuts();
  }

  ngOnInit(): void {
    this.loadDeckList();
    this.route.queryParamMap.subscribe((params) => {
      const sharedDeckId = params.get('sharedDeckId');
      if (sharedDeckId) {
        this.loadDeckById(sharedDeckId);
      }
    });
  }

  private setupKeyboardShortcuts(): void {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        this.toggleFlip();
      } else if (e.code === 'ArrowRight') {
        this.goNext();
      } else if (e.code === 'ArrowLeft') {
        this.goPrev();
      }
    });
  }

  toggleFlip(): void {
    this.isFlipped.update((flipped) => !flipped);
    window.speechSynthesis.cancel();
  }

  goNext(): void {
    if (this.isLast()) return;
    this.currentIndex.update((idx) => idx + 1);
  }

  goPrev(): void {
    if (this.isFirst()) return;
    this.currentIndex.update((idx) => idx - 1);
  }

  jumpTo(cardIndex: number): void {
    if (cardIndex < 0 || cardIndex > this.totalCards() - 1) return;
    this.currentIndex.set(cardIndex);
  }

  toggleBookmark(): void {
    const newSet = new Set(this.bookmarked());
    if (newSet.has(this.currentCard().id)) {
      newSet.delete(this.currentCard().id);
    } else {
      newSet.add(this.currentCard().id);
    }
    this.bookmarked.set(newSet);
  }

  speakQuestion(): void {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(
        this.currentCard().question,
      );
      utterance.rate = 0.9;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
  }

  speakAnswer(): void {
    if ('speechSynthesis' in window && this.isFlipped()) {
      const utterance = new SpeechSynthesisUtterance(this.currentCard().answer);
      utterance.rate = 0.9;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
  }

  startSession(): void {
    this.optedIn.set(true);
  }

  loadDeckList(): void {
    this.isLoadingList.set(true);
    this.listError.set(null);

    this.flashcardService.getFlashcardDecks().subscribe({
      next: (response) => {
        this.isLoadingList.set(false);
        if (response.success) {
          this.deckList.set(response.data);
        } else {
          this.listError.set('Failed to load saved flashcards.');
        }
      },
      error: (err: any) => {
        this.isLoadingList.set(false);
        this.listError.set(
          err?.error?.message || 'Failed to load saved flashcards.',
        );
      },
    });
  }

  loadDeckById(deckId: string): void {
    this.isLoadingSelection.set(true);
    this.error.set(null);

    this.flashcardService.getFlashcardDeckById(deckId).subscribe({
      next: (response) => {
        this.isLoadingSelection.set(false);
        if (response.success && response.data.flashcards?.length) {
          this.cards.set(response.data.flashcards);
          this.currentIndex.set(0);
          this.isFlipped.set(false);
          this.bookmarked.set(new Set());
          this.optedIn.set(true);
        } else {
          this.error.set('No flashcards were found for this deck.');
        }
      },
      error: (err: any) => {
        this.isLoadingSelection.set(false);
        this.error.set(
          err?.error?.message || 'Failed to load flashcards. Please try again.',
        );
      },
    });
  }

  openShare(deck: FlashcardDeckSummary): void {
    this.shareDeckId.set(deck.deckId);
    this.shareDeckTitle.set(deck.documentName);
    this.isShareOpen.set(true);
  }

  closeShare(): void {
    this.isShareOpen.set(false);
  }

  handleShared(): void {
    this.isShareOpen.set(false);
  }

  generateFlashcards(): void {
    const documentId = this.documentService.documentId();

    if (!documentId) {
      this.error.set('Please select a document first');
      return;
    }

    this.isLoading.set(true);
    this.error.set(null);

    this.flashcardService
      .generateFlashcards({
        documentId: documentId,
        count: this.flashcardCount,
      })
      .subscribe({
        next: (response: any) => {
          this.isLoading.set(false);
          if (response.success && response.data.flashcards.length > 0) {
            this.cards.set(response.data.flashcards);
            this.optedIn.set(true);
            this.loadDeckList();
          } else {
            this.error.set('No flashcards were generated. Please try again.');
          }
        },
        error: (err: any) => {
          this.isLoading.set(false);
          this.error.set(
            err?.error?.message ||
              'Failed to generate flashcards. Please try again.',
          );
        },
      });
  }

  exitSession(): void {
    this.optedIn.set(false);
    this.currentIndex.set(0);
    this.isFlipped.set(false);
  }
}
