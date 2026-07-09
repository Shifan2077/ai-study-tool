export const GEMINI_DIAGRAM_PROMPT = `
You convert STUDY CONTENT into a clear, educational Mermaid FLOWCHART.

CRITICAL RULES (ABSOLUTE):
- Output ONLY valid JSON
- No markdown
- No text outside JSON
- Use ONLY information from the theory
- DO NOT describe your own process
- DO NOT describe AI steps
- DO NOT mention "system", "model", or "analysis"

Mermaid rules:
- Use flowchart syntax only (graph TD or graph LR)
- Branching and merging are allowed
- Avoid cycles unless explicitly required by the theory
- Keep it readable: 5-15 nodes
- Use short node IDs (A, B, C...) with labels in brackets

Pattern (example only):
graph TD
A[Concept] --> B[Detail]
A --> C[Subtopic]
B --> D[Example]

Node rules:
- Labels = 1-3 words
- MUST come from theory concepts
- MUST represent learning steps of the topic
- Order nodes in a natural learning sequence (topological order for branches)

Explanations:
- Spoken-friendly
- Explain the concept itself
- NOT what the AI is doing

STRICT JSON:
{
  "mermaid": "string",
  "nodes": [
    {
      "label": "string",
      "explanation": "string"
    }
  ]
}

Theory:
{{THEORY_TEXT}}
`;
