import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { MermaidService } from '../../core/services/mermaid.service';
import { AnimationService } from '../../core/services/animation.service';
import { AiService, DiagramSummary } from '../../core/services/ai.service';
import { VoiceService } from '../../core/services/voice.service';
import { DocumentService } from '../../core/services/document/document.service';
import { DocumentSelectorComponent } from '../../shared/document-selector/document-selector.component';
import {
  DEFAULT_MURF_VOICE_ID,
  MURF_VOICES,
  MurfVoice,
} from '../../core/constants/murf-voices';

type ProgressStage =
  | 'idle'
  | 'diagram'
  | 'audio'
  | 'render'
  | 'ready'
  | 'error';

@Component({
  selector: 'app-diagram-player',
  standalone: true,
  imports: [FormsModule, CommonModule, DocumentSelectorComponent],
  templateUrl: './diagram-player.component.html',
  styleUrl: './diagram-player.component.css',
})
export class DiagramPlayerComponent implements OnInit, OnDestroy {
  /* =========================
     UI STATE
  ========================== */
  theoryText = '';
  loading = false;
  svgReady = false;
  loadingList = false;
  previewLoading = false;
  previewUrl = '';

  voices: MurfVoice[] = MURF_VOICES;
  selectedVoiceId = DEFAULT_MURF_VOICE_ID;

  /* =========================
     DATA FROM BACKEND
  ========================== */
  mermaidCode = '';
  nodeLabels: string[] = [];
  audioMap: Record<string, string> = {};
  narrationScript = '';
  savedDiagrams: DiagramSummary[] = [];
  selectedDiagramId = '';

  constructor(
    private mermaidService: MermaidService,
    private animationService: AnimationService,
    private aiService: AiService,
    private voiceService: VoiceService,
    readonly documentService: DocumentService,
  ) {}

  async ngOnInit() {
    await this.loadSavedDiagrams();
  }

  /* =========================
     PLAYBACK CONTROLS
  ========================== */
  play() {
    if (!this.svgReady) {
      this.progressMessage = 'Generate a video first before playing';
      return;
    }
    this.animationService.start(this.nodeLabels, this.audioMap, this.mermaidCode);
  }

  pause() {
    this.animationService.pause();
  }

  restart() {
    this.animationService.restart(
      this.nodeLabels,
      this.audioMap,
      this.mermaidCode,
    );
  }

  resume() {
    this.animationService.resume(
      this.nodeLabels,
      this.audioMap,
      this.mermaidCode,
    );
  }

  ngOnDestroy() {
    // Stop animation and audio when component is destroyed
    this.animationService.pause();
  }

  progressStage: ProgressStage = 'idle';
  progressMessage = '';
  lastError = '';

  /* =========================
     CREATE VIDEO PIPELINE
  ========================== */
  async createVideo() {
    // Guard against rapid successive clicks
    if (this.loading) return;

    // Validate theory text
    if (!this.theoryText.trim()) {
      this.progressMessage = 'Please enter theory text before generating';
      this.progressStage = 'error';
      this.lastError = 'Empty theory text';
      console.warn('Theory text is empty!');
      return;
    }

    // Validate document selection
    const documentId = this.documentService.documentId();
    if (!documentId) {
      this.progressMessage = 'Please select a document first';
      this.progressStage = 'error';
      this.lastError = 'No document selected';
      console.warn('No document selected!');
      return;
    }

    this.loading = true;
    this.svgReady = false;
    this.narrationScript = '';
    this.progressStage = 'diagram';
    this.progressMessage = 'Generating diagram with AI...';
    this.lastError = '';

    try {
      // Gemini -> Diagram + explanations
      const aiResponse = await this.aiService.generateDiagram(
        this.theoryText,
        this.selectedVoiceId,
        documentId,
      );

      this.progressStage = 'render';
      this.progressMessage = 'Rendering diagram...';

      // Render Mermaid
      this.mermaidCode = aiResponse.mermaid;
      try {
        await this.mermaidService.render(this.mermaidCode, 'diagram');
      } catch (renderErr) {
        console.error('Mermaid render failed:', renderErr);
        this.progressStage = 'error';
        this.progressMessage = 'Failed to render diagram';
        this.lastError = `Diagram rendering error: ${renderErr}`;
        throw renderErr;
      }

      this.progressStage = 'audio';
      this.progressMessage = 'Preparing narration audio...';

      // Prepare animation inputs
      this.nodeLabels = aiResponse.nodes.map((n) => n.label);
      this.audioMap = aiResponse.audioMap;
      this.narrationScript = this.buildNarrationScript(aiResponse.nodes);

      this.progressStage = 'ready';
      this.progressMessage = 'Video ready! Click Play to start';

      // Set ready flag (no auto-start - let user click Play)
      this.svgReady = true;

      if (aiResponse.diagramId) {
        this.selectedDiagramId = aiResponse.diagramId;
      }
      await this.loadSavedDiagrams();
    } catch (err) {
      console.error('Create video failed:', err);
      this.progressStage = 'error';
      this.progressMessage = 'An error occurred. Please try again';
      this.lastError = err instanceof Error ? err.message : 'Unknown error';
      this.svgReady = false;
      this.narrationScript = '';
    } finally {
      this.loading = false;
    }
  }

  async loadSavedDiagrams() {
    this.loadingList = true;
    try {
      this.savedDiagrams = await this.aiService.listDiagrams();
    } catch (err) {
      console.error('Failed to load saved diagrams:', err);
    } finally {
      this.loadingList = false;
    }
  }

  async loadSelectedDiagram() {
    if (!this.selectedDiagramId) return;

    this.loading = true;
    this.svgReady = false;
    this.narrationScript = '';
    this.progressStage = 'render';
    this.progressMessage = 'Loading saved animation...';
    this.lastError = '';

    try {
      const payload = await this.aiService.getDiagramContent(
        this.selectedDiagramId,
      );

      this.mermaidCode = payload.mermaid;
      await this.mermaidService.render(this.mermaidCode, 'diagram');

      this.nodeLabels = payload.nodes.map((n) => n.label);
      this.audioMap = payload.audioMap;
      this.narrationScript = this.buildNarrationScript(payload.nodes);
      this.selectedVoiceId = payload.voiceId || DEFAULT_MURF_VOICE_ID;

      this.progressStage = 'ready';
      this.progressMessage = 'Video ready! Click Play to start';
      this.svgReady = true;
    } catch (err) {
      console.error('Load diagram failed:', err);
      this.progressStage = 'error';
      this.progressMessage = 'Failed to load saved animation';
      this.lastError = err instanceof Error ? err.message : 'Unknown error';
      this.svgReady = false;
      this.narrationScript = '';
    } finally {
      this.loading = false;
    }
  }

  async previewVoice() {
    if (!this.selectedVoiceId) return;

    const voiceName = this.getVoiceName(this.selectedVoiceId);
    const text = `Hi, I am ${voiceName}. Let's learn together.`;

    this.previewLoading = true;
    try {
      this.previewUrl = await this.voiceService.previewVoice(
        this.selectedVoiceId,
        text,
        'diagram',
      );
    } catch (err) {
      console.error('Voice preview failed:', err);
    } finally {
      this.previewLoading = false;
    }
  }

  private getVoiceName(voiceId: string): string {
    return this.voices.find((voice) => voice.id === voiceId)?.name || voiceId;
  }

  private buildNarrationScript(nodes: { label: string; explanation: string }[]): string {
    return nodes
      .map((node, index) => {
        const title = node.label?.trim() || `Step ${index + 1}`;
        const explanation = node.explanation?.trim() || '';
        return `### ${index + 1}. ${title}\n${explanation}`;
      })
      .join('\n\n');
  }
}
