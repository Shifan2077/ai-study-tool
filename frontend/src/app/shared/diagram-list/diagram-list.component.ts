import {
  Component,
  OnInit,
  signal,
  computed,
  inject,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  DiagramService,
  DiagramListItem,
  DiagramDetail,
} from '../../core/services/diagram/diagram.service';

@Component({
  selector: 'app-diagram-list',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './diagram-list.component.html',
  styleUrl: './diagram-list.component.css',
})
export class DiagramListComponent implements OnInit {
  private diagramService = inject(DiagramService);

  // Local signals
  readonly currentPage = signal(1);
  readonly loadingDetail = signal(false);
  readonly errorMessage = signal<string | null>(null);

  // Output event
  readonly diagramSelected = output<DiagramDetail>();

  // Get signals from service
  readonly diagrams = this.diagramService.diagramsList;
  readonly loading = this.diagramService.diagramsLoading;
  readonly hasMore = this.diagramService.hasMoreDiagrams;

  // Computed values
  readonly emptyState = computed(
    () => this.diagrams().length === 0 && !this.loading(),
  );

  ngOnInit(): void {
    // Reset and fetch first page on init
    this.diagramService.resetDiagramsList();
    this.loadDiagrams();
  }

  async loadDiagrams(): Promise<void> {
    if (this.loading() || !this.hasMore()) {
      return;
    }

    try {
      await this.diagramService.fetchDiagrams(this.currentPage());
      this.currentPage.update((page) => page + 1);
      this.errorMessage.set(null);
    } catch (error) {
      this.errorMessage.set('Failed to load diagrams. Please try again.');
      console.error('Error loading diagrams:', error);
    }
  }

  async selectDiagram(diagram: DiagramListItem): Promise<void> {
    this.loadingDetail.set(true);
    this.errorMessage.set(null);

    try {
      const detail = await this.diagramService.getDiagramById(
        diagram.diagramId,
      );
      this.diagramSelected.emit(detail);
    } catch (error) {
      this.errorMessage.set(
        'Failed to load diagram details. Please try again.',
      );
      console.error('Error loading diagram detail:', error);
    } finally {
      this.loadingDetail.set(false);
    }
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
      this.loadDiagrams();
    }
  }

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
