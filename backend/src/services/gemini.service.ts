/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return */
import fetch from 'node-fetch';
import { GEMINI_DIAGRAM_PROMPT } from '../utils/geminiPrompt.js';
import logger from '../utils/logger.js';

export interface DiagramNode {
  label: string;
  explanation: string;
}

export interface GeminiDiagramResponse {
  mermaid: string;
  nodes: DiagramNode[];
}

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

const log = logger.child({ module: 'gemini-service' });

function extractJson(raw: string): string {
  // Remove ```json and ``` wrappers
  return raw
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();
}

export async function generateDiagramFromGemini(theory: string): Promise<GeminiDiagramResponse> {
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new Error('GOOGLE_API_KEY missing');

  const prompt = `
${GEMINI_DIAGRAM_PROMPT.replace('{{THEORY_TEXT}}', theory)}
`;

  const res = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }]
    })
  });

  const data: any = await res.json();

  log.debug('Gemini response received');

  if (data.error) {
    log.error({ error: data }, 'Gemini error');

    const retry = data.error.details?.find((d: any) => d['@type']?.toString().includes('RetryInfo'))?.retryDelay;

    throw new Error(`Gemini quota exceeded. Retry after ${retry || 'some time'}`);
  }

  const parts = data.candidates?.[0]?.content?.parts;

  if (!Array.isArray(parts)) {
    throw new Error('Invalid Gemini response');
  }

  const rawText = parts
    .map((p: any) => p.text)
    .filter(Boolean)
    .join('');

  if (!rawText.trim()) {
    throw new Error('Invalid Gemini response');
  }

  // ✅ THIS IS THE MISSING STEP
  const cleanedText = extractJson(rawText);

  try {
    return JSON.parse(cleanedText);
  } catch {
    log.error({ text: cleanedText }, 'JSON parse failed');
    throw new Error('Gemini returned malformed JSON');
  }
}
