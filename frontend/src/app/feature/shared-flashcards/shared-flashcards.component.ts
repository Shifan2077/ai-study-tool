import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import {
  LucideAngularModule,
  BookMarked,
  Loader2,
  AlertCircle,
} from 'lucide-angular';
import {
  FlashcardService,
  SharedFlashcardDeck,
} from '../../core/services/flashcard/flashcard.service';

@Component({
  selector: 'app-shared-flashcards',
  standalone: true,
  imports: [CommonModule, RouterModule, LucideAngularModule],
  templateUrl: './shared-flashcards.component.html',
})
export class SharedFlashcardsComponent implements OnInit {
  readonly BookMarked = BookMarked;
  readonly Loader2 = Loader2;
  readonly AlertCircle = AlertCircle;

  private flashcardService = inject(FlashcardService);

  readonly decks = signal<SharedFlashcardDeck[]>([]);
  readonly isLoading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.loadSharedDecks();
  }

  loadSharedDecks(): void {
    this.isLoading.set(true);
    this.error.set(null);

    this.flashcardService.getSharedDecks().subscribe({
      next: (response) => {
        this.isLoading.set(false);
        if (response.success) {
          this.decks.set(response.data || []);
        } else {
          this.error.set('Failed to load shared flashcards.');
        }
      },
      error: (err: any) => {
        this.isLoading.set(false);
        this.error.set(
          err?.error?.message || 'Failed to load shared flashcards.',
        );
      },
    });
  }
}
