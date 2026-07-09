import {
  Component,
  OnInit,
  AfterViewInit,
  signal,
  computed,
  inject,
  effect,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DiagramListComponent } from '../../shared/diagram-list/diagram-list.component';
import {
  LucideAngularModule,
  AlertCircle,
  Loader2,
  Eye,
  Code2,
  ZoomIn,
  ZoomOut,
  Maximize,
  Minimize,
  Check,
} from 'lucide-angular';
import { MermaidService } from '../../core/services/mermaid.service';
import { DocumentService } from '../../core/services/document/document.service';
import {
  DiagramService,
  DiagramResponse,
  DiagramDetail,
} from '../../core/services/diagram/diagram.service';
import { animate } from 'motion';

@Component({
  selector: 'app-diagram-generator',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    LucideAngularModule,
    DiagramListComponent,
  ],
  templateUrl: './diagram-generator.component.html',
  styleUrl: './diagram-generator.component.css',
})
export class DiagramGeneratorComponent implements OnInit, AfterViewInit {
  readonly AlertCircle = AlertCircle;
  readonly Loader2 = Loader2;
  readonly Eye = Eye;
  readonly Code2 = Code2;
  readonly ZoomIn = ZoomIn;
  readonly ZoomOut = ZoomOut;
  readonly Maximize = Maximize;
  readonly Minimize = Minimize;
  readonly Check = Check;

  @ViewChild('diagramPreviewContainer') diagramPreviewContainer:
    | ElementRef
    | undefined;

  private mermaidService = inject(MermaidService);
  private diagramService = inject(DiagramService);
  readonly documentService = inject(DocumentService);

  // State signals
  readonly isLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly prompt = signal('');
  readonly showPreview = signal(true);
  readonly generatedDiagram = signal<DiagramResponse['data'] | null>(null);
  readonly zoomLevel = signal(100);
  readonly isFullscreen = signal(false);
  readonly isCodeCopied = signal(false);
  readonly viewingFromList = signal(false);

  // Computed values
  readonly promptLength = computed(() => this.prompt().length);
  readonly isPromptValid = computed(() => {
    const trimmed = this.prompt().trim();
    return trimmed.length > 0 && trimmed.length <= 200;
  });
  readonly isSubmitDisabled = computed(
    () => !this.isPromptValid() || this.isLoading(),
  );
  readonly currentDocument = computed(() => this.documentService.document());
  readonly hasDocument = computed(() => this.documentService.hasDocument());
  readonly diagramGenerated = computed(() => !!this.generatedDiagram());
  readonly transformStyle = computed(() => `scale(${this.zoomLevel() / 100})`);

  private diagramChange = effect(() => {
    this.generatedDiagram();
    if (this.generatedDiagram()) {
      queueMicrotask(() => this.animateDiagram());
    }
  });

  ngOnInit(): void {
    // Initialize any required state
  }

  ngAfterViewInit(): void {
    // Setup fullscreen change listener
    this.setupFullscreenListener();
  }

  onPromptInput(value: string): void {
    // Only accept up to 200 characters
    this.prompt.set(value.substring(0, 200));
  }

  generateDiagram(): void {
    const documentId = this.currentDocument()?.documentId;

    if (!documentId) {
      this.error.set('Please upload a document first from the chat page');
      return;
    }

    if (!this.isPromptValid()) {
      this.error.set('Please enter a valid prompt (1-200 characters)');
      return;
    }

    this.isLoading.set(true);
    this.error.set(null);

    const request = {
      documentId,
      prompt: this.prompt().trim(),
      topK: 5,
    };

    this.diagramService.generateDiagram(request).subscribe({
      next: (response: DiagramResponse) => {
        this.isLoading.set(false);
        if (response.success && response.data) {
          this.generatedDiagram.set(response.data);
          this.showPreview.set(true);
          this.zoomLevel.set(100);
          this.viewingFromList.set(false);
          this.renderDiagram(response.data.mermaidCode);
        } else {
          this.error.set('Failed to generate diagram. Please try again.');
        }
      },
      error: (err: any) => {
        this.isLoading.set(false);
        const errorMessage =
          err?.error?.message ||
          err?.message ||
          'Failed to generate diagram. Please try again.';
        this.error.set(errorMessage);
      },
    });
  }

  onDiagramSelected(diagram: DiagramDetail): void {
    // Convert DiagramDetail to match DiagramResponse data format
    const diagramData = {
      diagramId: diagram.diagramId,
      mermaidCode: diagram.mermaidCode,
      summary: diagram.summary,
      sourceChunks: '', // Not provided in detail response
      createdAt: diagram.createdAt,
    };
    this.generatedDiagram.set(diagramData);
    this.showPreview.set(true);
    this.zoomLevel.set(100);
    this.viewingFromList.set(true);
    this.renderDiagram(diagram.mermaidCode);
  }

  resetView(): void {
    this.generatedDiagram.set(null);
    this.viewingFromList.set(false);
    this.error.set(null);
    this.prompt.set('');
  }

  private renderDiagram(mermaidCode: string): void {
    // Delay to ensure container is rendered
    setTimeout(() => {
      this.mermaidService.render(mermaidCode, 'mermaid-diagram');
      // Make the SVG responsive after rendering
      setTimeout(() => this.makeSvgResponsive(), 50);
    }, 0);
  }

  private makeSvgResponsive(): void {
    const svgElements = document.querySelectorAll('#mermaid-diagram svg');
    svgElements.forEach((svg) => {
      const viewBox = svg.getAttribute('viewBox');
      if (!viewBox) {
        const width = svg.getAttribute('width');
        const height = svg.getAttribute('height');
        if (width && height) {
          svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        }
      }
      // Set dimensions to allow responsive scaling
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '100%');
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    });
  }

  toggleView(showPreview: boolean): void {
    this.showPreview.set(showPreview);
    if (showPreview && this.generatedDiagram()) {
      // Re-render when switching to preview
      setTimeout(() => {
        this.mermaidService.render(
          this.generatedDiagram()!.mermaidCode,
          'mermaid-diagram',
        );
        // Make the SVG responsive after rendering
        setTimeout(() => this.makeSvgResponsive(), 50);
      }, 0);
    }
  }

  copyCode(): void {
    const code = this.generatedDiagram()?.mermaidCode;
    if (code) {
      navigator.clipboard.writeText(code).then(() => {
        // Show visual feedback
        this.isCodeCopied.set(true);
        // Reset after 2 seconds
        setTimeout(() => {
          this.isCodeCopied.set(false);
        }, 2000);
      });
    }
  }

  zoomInDiagram(): void {
    const newZoom = Math.min(this.zoomLevel() + 10, 200);
    this.zoomLevel.set(newZoom);
  }

  zoomOutDiagram(): void {
    const newZoom = Math.max(this.zoomLevel() - 10, 50);
    this.zoomLevel.set(newZoom);
  }

  resetZoom(): void {
    this.zoomLevel.set(100);
  }

  toggleFullscreen(): void {
    const container = this.diagramPreviewContainer?.nativeElement;
    if (!container) return;

    if (!this.isFullscreen()) {
      if (container.requestFullscreen) {
        container.requestFullscreen().catch(() => {
          console.log('Fullscreen request failed');
        });
      }
      this.isFullscreen.set(true);
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {
          console.log('Fullscreen exit failed');
        });
      }
      this.isFullscreen.set(false);
    }
  }

  private setupFullscreenListener(): void {
    document.addEventListener('fullscreenchange', () => {
      // If not in fullscreen and signal says we are, update it
      if (!document.fullscreenElement && this.isFullscreen()) {
        this.isFullscreen.set(false);
      }
    });
  }

  private animateDiagram(): void {
    requestAnimationFrame(() => {
      // Animate diagram container
      const diagContainer = document.querySelector('.diagram-container');
      if (diagContainer) {
        animate(
          diagContainer as Element,
          { opacity: [0, 1], y: [16, 0] },
          { duration: 0.4, ease: 'easeOut' },
        );
      }

      // Animate summary card
      const summaryCard = document.querySelector('.summary-card');
      if (summaryCard) {
        animate(
          summaryCard as Element,
          { opacity: [0, 1], x: [-12, 0] },
          { duration: 0.4, ease: 'easeOut' },
        );
      }
    });
  }
}
