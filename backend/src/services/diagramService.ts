/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import logger from '../utils/logger.js';
import { ENV } from '../config/env-config.js';
import HybridRetriever from './rag-model/vectordb/hybridRetriever.js';
import VectorDBService from './rag-model/vectordb/vectorDBService.js';
import type { PrismaClient } from '@prisma/client';
import type { DiagramGenerationResult, DiagramGenerationResponse } from '../types/diagram.types.js';
import { PromptTemplate } from '@langchain/core/prompts';

export class DiagramService {
  private log = logger.child({ module: 'diagram-service' });
  private llm: ChatGoogleGenerativeAI;
  private retriever: HybridRetriever;

  constructor() {
    this.llm = new ChatGoogleGenerativeAI({
      model: 'gemini-2.5-flash',
      apiKey: ENV.GOOGLE_API_KEY,
      temperature: 0.3
    });

    const vectorDBService = new VectorDBService();
    this.retriever = new HybridRetriever(vectorDBService.pinecone);
  }

  // generate mermaid diagram from document context using RAG
  async generateMermaidDiagramFromDocument(
    userId: string,
    documentId: string,
    prompt: string,
    topK: number,
    prisma: PrismaClient
  ): Promise<DiagramGenerationResponse> {
    try {
      this.log.info(`[Diagram] Generating diagram for user ${userId}, document ${documentId}`);

      // verify document exists and belongs to user
      const document = await prisma.document.findFirst({
        where: {
          documentId,
          userId
        }
      });
      if (!document) {
        throw new Error('Document not found or does not belong to user');
      }

      // retrieve relevant chunks using RAG
      const chunks = await this.retriever.retrieveChunks(prompt, userId, documentId, undefined, topK);

      if (chunks.length === 0) {
        throw new Error('No relevant content found in the document for this query');
      }
      this.log.info(`[Diagram] Retrieved ${chunks.length} chunks for diagram generation`);

      // generate mermaid diagram using LLM
      const diagramResult = await this.generateMermaidDiagram(chunks, prompt);

      const sanitizedCode = this.sanitizeMermaidCode(diagramResult.mermaidCode);

      // validate mermaid syntax
      this.validateMermaidSyntax(sanitizedCode);

      // save to database
      const savedDiagram = await prisma.diagram.create({
        data: {
          userId,
          documentId,
          mermaidCode: diagramResult.mermaidCode,
          summary: diagramResult.summary,
          topic: prompt
        }
      });

      this.log.info(`[Diagram] Successfully generated diagram ${savedDiagram.diagramId}`);

      return {
        diagramId: savedDiagram.diagramId,
        mermaidCode: savedDiagram.mermaidCode,
        summary: savedDiagram.summary,
        createdAt: savedDiagram.createdAt,
        topic: savedDiagram.topic ?? prompt
      };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.log.error({ err }, '[Diagram] Failed to generate diagram');
      throw err;
    }
  }

  // generate Mermaid diagram code using LLM
  private async generateMermaidDiagram(
    chunks: Array<{ content: string }>,
    userPrompt: string
  ): Promise<DiagramGenerationResult> {
    const context = chunks.map((c) => c.content).join('\n\n---\n\n');

    const prompt = PromptTemplate.fromTemplate(`
You are an expert at creating educational Mermaid diagrams. Based on the provided context and user request, generate an appropriate diagram.

**AVAILABLE DIAGRAM TYPES:**
- flowchart: For processes, workflows, algorithms, decision trees
- sequenceDiagram: For interactions between entities over time
- classDiagram: For object-oriented structures, relationships
- erDiagram: For database schemas, entity relationships
- stateDiagram-v2: For state machines, lifecycle diagrams
- graph TD/LR: For general concept relationships

**CONTEXT FROM DOCUMENT:**
{context}

**USER REQUEST:**
{userPrompt}

**INSTRUCTIONS:**
1. Analyze the context and determine the BEST diagram type
2. Create a clear, educational Mermaid diagram (max 15 nodes/elements)
3. Use concise labels (2-5 words per node)
4. Ensure syntax is valid and error-free. Do not include () parenthesis. They cause error
5. Write a brief summary (4-5 sentences) explaining diagram

**RESPOND IN VALID JSON FORMAT ONLY:**
{{
  "mermaidCode": "complete valid mermaid syntax here",
  "summary": "4-5 sentence explanation of the diagram"
}}

**IMPORTANT:** 
- Return ONLY valid JSON, no markdown code blocks
- Ensure mermaidCode is syntactically correct
- Use proper Mermaid syntax for the chosen diagram type
`);

    const formattedPrompt = await prompt.format({ context, userPrompt });
    const response = await this.llm.invoke(formattedPrompt);
    const responseText = response.content as string;

    // Extract JSON from response (handle potential markdown wrapping)
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Failed to extract valid JSON from LLM response');
    }

    const result = JSON.parse(jsonMatch[0]) as DiagramGenerationResult;

    // Validate required fields
    if (!result.mermaidCode || !result.summary) {
      throw new Error('LLM response missing required fields');
    }

    return result;
  }

  // basic validation of mermaid syntax
  private validateMermaidSyntax(mermaidCode: string): void {
    // Basic checks for common syntax errors
    if (!mermaidCode || mermaidCode.trim().length === 0) {
      throw new Error('Mermaid code is empty');
    }

    const validTypes = [
      'flowchart',
      'graph',
      'sequenceDiagram',
      'classDiagram',
      'erDiagram',
      'stateDiagram-v2',
      'stateDiagram'
    ];

    const hasValidType = validTypes.some((type) => mermaidCode.trim().startsWith(type));

    if (!hasValidType) {
      throw new Error('Invalid Mermaid diagram type');
    }

    // Check for minimum content (at least one node/element)
    if (mermaidCode.split('\n').filter((line) => line.trim().length > 0).length < 2) {
      throw new Error('Mermaid diagram appears incomplete');
    }
  }

  // sanitize mermaid code to remove errors
  private sanitizeMermaidCode(mermaidCode: string): string {
    // Split into lines and process each
    const sanitized = mermaidCode
      .split('\n')
      .map((line) => {
        // Skip empty lines and comment lines
        if (!line.trim() || line.trim().startsWith('%%')) {
          return line;
        }

        // Pattern: NodeId[Label with (parentheses)] or NodeId["Label with (parentheses)"]
        // This regex finds bracket pairs and removes parentheses inside them
        const nodePattern = /(\w+)\[(.*?)\]/g;
        line = line.replace(nodePattern, (match, nodeId, label) => {
          // Remove parentheses from label while preserving content
          const cleanLabel = label.replace(/[()]/g, '');
          return `${nodeId}[${cleanLabel}]`;
        });

        // Also handle quoted labels with parentheses
        const quotedPattern = /(\w+)\["(.*?)"\]/g;
        line = line.replace(quotedPattern, (match, nodeId, label) => {
          const cleanLabel = label.replace(/[()]/g, '');
          return `${nodeId}["${cleanLabel}"]`;
        });

        return line;
      })
      .join('\n');

    return sanitized;
  }

  /**
   * List user's diagrams with pagination
   */
  async listUserDiagrams(
    userId: string,
    page: number = 1,
    limit: number = 10,
    prisma: PrismaClient
  ): Promise<{
    diagrams: Array<{ diagramId: string; documentName: string | null; createdAt: Date; topic: string | null }>;
    hasMore: boolean;
  }> {
    try {
      this.log.info(`Listing diagrams for user ${userId}, page: ${page}, limit: ${limit}`);

      const skip = (page - 1) * limit;
      const take = limit + 1; // Fetch one extra to determine if there are more results

      // Fetch diagrams with pagination, including document name
      const diagrams = await prisma.diagram.findMany({
        where: { userId },
        select: {
          diagramId: true,
          createdAt: true,
          topic: true,
          document: {
            select: { fileName: true }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take
      });

      // Check if there are more results
      let hasMore = false;
      if (diagrams.length > limit) {
        hasMore = true;
        diagrams.pop(); // Remove the extra diagram
      }

      this.log.info(`Retrieved ${diagrams.length} diagrams for user ${userId}`);

      // Transform to match expected response format
      const transformedDiagrams = diagrams.map((d) => ({
        diagramId: d.diagramId,
        documentName: d.document?.fileName ?? null,
        createdAt: d.createdAt,
        topic: d.topic ?? null
      }));

      return {
        diagrams: transformedDiagrams,
        hasMore
      };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.log.error({ err }, 'Error listing user diagrams');
      throw err;
    }
  }

  /**
   * Get a single diagram by ID
   */
  async getDiagramById(
    diagramId: string,
    userId: string,
    prisma: PrismaClient
  ): Promise<{
    diagramId: string;
    mermaidCode: string;
    summary: string;
    documentName: string | null;
    createdAt: Date;
    topic: string | null;
  }> {
    try {
      this.log.info(`Fetching diagram ${diagramId} for user ${userId}`);

      const diagram = await prisma.diagram.findUnique({
        where: { diagramId },
        select: {
          diagramId: true,
          mermaidCode: true,
          summary: true,
          createdAt: true,
          userId: true,
          topic: true,
          document: {
            select: { fileName: true }
          }
        }
      });

      if (!diagram) {
        throw new Error('Diagram not found');
      }

      // Verify ownership
      if (diagram.userId !== userId) {
        throw new Error('Unauthorized: Diagram does not belong to user');
      }

      this.log.info(`Successfully retrieved diagram ${diagramId}`);

      return {
        diagramId: diagram.diagramId,
        mermaidCode: diagram.mermaidCode,
        summary: diagram.summary,
        documentName: diagram.document?.fileName ?? null,
        createdAt: diagram.createdAt,
        topic: diagram.topic ?? null
      };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      this.log.error({ err }, `Error fetching diagram ${diagramId}`);
      throw err;
    }
  }
}
