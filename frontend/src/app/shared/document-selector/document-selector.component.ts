import {
  Component,
  OnInit,
  signal,
  computed,
  inject,
  output,
  effect,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  DocumentService,
  DocumentListItem,
} from '../../core/services/document/document.service';

@Component({
  selector: 'app-document-selector',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './document-selector.component.html',
  styleUrl: './document-selector.component.css',
})
export class DocumentSelectorComponent implements OnInit {
  private documentService = inject(DocumentService);

  // Local signals
  readonly showDropdown = signal(false);
  readonly currentPage = signal(1);
  readonly errorMessage = signal<string | null>(null);

  // Get signals from service
  readonly documents = this.documentService.documentsList;
  readonly loading = this.documentService.documentsLoading;
  readonly hasMore = this.documentService.hasMoreDocuments;
  readonly selectedDocument = this.documentService.document;

  // Output event when document is selected
  readonly documentSelected = output<DocumentListItem>();

  // Computed values
  readonly emptyState = computed(
    () => this.documents().length === 0 && !this.loading(),
  );

  constructor() {
    // Auto-close dropdown when clicking outside
    effect(() => {
      if (this.showDropdown()) {
        setTimeout(() => {
          document.addEventListener('click', this.handleOutsideClick);
        }, 0);
      } else {
        document.removeEventListener('click', this.handleOutsideClick);
      }
    });
  }

  ngOnInit(): void {
    // Reset and fetch first page on init
    this.documentService.resetDocumentsList();
    this.loadDocuments();
  }

  async loadDocuments(): Promise<void> {
    if (this.loading() || !this.hasMore()) {
      return;
    }

    try {
      await this.documentService.fetchDocuments(this.currentPage());
      this.currentPage.update((page) => page + 1);
      this.errorMessage.set(null);
    } catch (error) {
      this.errorMessage.set('Failed to load documents. Please try again.');
      console.error('Error loading documents:', error);
    }
  }

  toggleDropdown(): void {
    this.showDropdown.update((show) => !show);
  }

  selectDocument(doc: DocumentListItem): void {
    this.documentService.setDocument(
      doc.documentId,
      doc.fileName,
      doc.uploadedAt,
    );
    this.documentSelected.emit(doc);
    this.showDropdown.set(false);
  }

  onScroll(event: Event): void {
    const element = event.target as HTMLElement;
    const threshold = 50; // pixels from bottom to trigger load

    if (
      element.scrollHeight - element.scrollTop - element.clientHeight <
        threshold &&
      !this.loading() &&
      this.hasMore()
    ) {
      this.loadDocuments();
    }
  }

  private handleOutsideClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement;
    const dropdown = document.querySelector('.document-selector-container');

    if (dropdown && !dropdown.contains(target)) {
      this.showDropdown.set(false);
    }
  };

  formatDate(date: Date): string {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  }
}
