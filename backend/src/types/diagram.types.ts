export interface DiagramGenerationResult {
  mermaidCode: string;
  summary: string;
}

export interface DiagramGenerationResponse {
  diagramId: string;
  mermaidCode: string;
  summary: string;
  createdAt: Date;
  topic?: string;
}
