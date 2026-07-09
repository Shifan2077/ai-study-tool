import { Injectable } from '@angular/core';
import { AudioService } from './audio.service';
import anime from 'animejs';

@Injectable({ providedIn: 'root' })
export class AnimationService {
  constructor(private audioService: AudioService) {}

  private paused = false;
  private resuming = false;
  private currentIndex = 0;
  private runId = 0; // 👈 prevents double loops

  /* =========================
     INITIAL HIDE
     ========================= */
hideAllInstantly() {
  document.querySelectorAll<SVGGElement>('svg g.node')
    .forEach(n => n.style.opacity = '0');

  document.querySelectorAll<SVGPathElement>('svg path.flowchart-link')
    .forEach(p => {
      const len = p.getTotalLength();
      p.style.opacity = '0';
      p.setAttribute('stroke-dasharray', `${len}`);
      p.setAttribute('stroke-dashoffset', `${len}`);
    });

  document.querySelectorAll<SVGPathElement>('svg path.arrowheadPath')
    .forEach(p => p.style.opacity = '0');
}

  /* =========================
     MAIN SEQUENCE
     ========================= */
  async start(
    nodeLabels: string[],
    audioMap: Record<string, string>,
    mermaidCode?: string,
  ) {
    const myRun = ++this.runId; // 👈 invalidate old runs
    this.paused = false;

    await new Promise(r => setTimeout(r, 80));

  this.hideAllInstantly();

    const nodes = Array.from(
      document.querySelectorAll<SVGGElement>('svg g.node')
    );

    const edges = Array.from(
      document.querySelectorAll<SVGPathElement>('svg g.edgePath path')
    );

    const arrowPaths = Array.from(
      document.querySelectorAll<SVGPathElement>('svg path.arrowheadPath')
    );

    const edgesByFromLabel = this.buildEdgeMap(mermaidCode, edges.length);
    const useEdgeMap = edgesByFromLabel.size > 0 && edges.length > 0;
    const nodeElementByLabel = this.buildNodeMap(nodes);

    for (; this.currentIndex < nodes.length; this.currentIndex++) {
      if (this.paused || myRun !== this.runId) return;

      const desiredLabel = nodeLabels[this.currentIndex] ?? '';
      const normalizedLabel = this.normalizeLabel(desiredLabel);
      const node =
        nodeElementByLabel.get(normalizedLabel) ?? nodes[this.currentIndex];
      const label = node.textContent
        ?.replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();

      if (!label) continue;

      /* =========================
         1️⃣ NODE APPEAR
         ========================= */
      if (!this.resuming) {
        await anime({
          targets: node,
          opacity: [0, 1],
          duration: 500,
          easing: 'easeOutQuad'
        }).finished;
      }

      if (this.paused || myRun !== this.runId) return;

      /* =========================
         2️⃣ AUDIO
         ========================= */
      const safeKey = label.replace(/[^a-z0-9]/g, '_');
      const audioSrc = audioMap[safeKey];

      if (audioSrc) {
        await this.audioService.play(
          audioSrc,
          this.resuming && this.audioService.hasPausedAudio()
        );
      }

      this.resuming = false;
      if (this.paused || myRun !== this.runId) return;

      /* =========================
   3️⃣ EDGE DRAW (after audio)
   ========================= */

      if (useEdgeMap) {
        const edgeIndices = edgesByFromLabel.get(normalizedLabel) ?? [];
        for (const edgeIndex of edgeIndices) {
          const edge = edges[edgeIndex];
          if (!edge) continue;
          const arrow = arrowPaths[edgeIndex];
          await this.animateEdge(edge, arrow);
          if (this.paused || myRun !== this.runId) return;
        }
      } else {
        const edgeIndex = this.currentIndex;
        const edgePaths = Array.from(
          document.querySelectorAll<SVGPathElement>('svg path.flowchart-link')
        );

        if (edgeIndex < edgePaths.length) {
          const edge = edgePaths[edgeIndex];
          const arrow = arrowPaths[edgeIndex];
          await this.animateEdge(edge, arrow);
        }
      }



    }
  }

  /* =========================
     CONTROLS
     ========================= */
  pause() {
    this.paused = true;
    this.audioService.pause();
  }

  resume(
    nodeLabels: string[],
    audioMap: Record<string, string>,
    mermaidCode?: string,
  ) {
    if (!this.paused) return;
    this.paused = false;
    this.resuming = true;
    this.start(nodeLabels, audioMap, mermaidCode);
  }

  restart(
    nodeLabels: string[],
    audioMap: Record<string, string>,
    mermaidCode?: string,
  ) {
    this.runId++; // 👈 kill previous loop
    this.paused = false;
    this.resuming = false;
    this.currentIndex = 0;
    this.audioService.stop();
    this.start(nodeLabels, audioMap, mermaidCode);
  }

  private animateEdge(edge: SVGPathElement, arrow?: SVGPathElement) {
    const len = edge.getTotalLength();
    edge.style.opacity = '0';
    if (arrow) arrow.style.opacity = '0';

    edge.setAttribute('stroke-dasharray', `${len}`);
    edge.setAttribute('stroke-dashoffset', `${len}`);

    return anime({
      targets: edge,
      strokeDashoffset: [len, 0],
      opacity: [0, 1],
      duration: 700,
      easing: 'easeInOutSine',
      begin: () => {
        if (arrow) arrow.style.opacity = '1';
      }
    }).finished;
  }

  private buildNodeMap(nodes: SVGGElement[]) {
    const map = new Map<string, SVGGElement>();
    for (const node of nodes) {
      const label = this.normalizeLabel(node.textContent || '');
      if (label && !map.has(label)) {
        map.set(label, node);
      }
    }
    return map;
  }

  private buildEdgeMap(mermaidCode: string | undefined, edgeCount: number) {
    const map = new Map<string, number[]>();
    if (!mermaidCode || edgeCount === 0) return map;

    const { edges } = this.parseMermaid(mermaidCode);
    if (!edges.length) return map;

    edges.forEach((edge, index) => {
      const key = this.normalizeLabel(edge.from);
      if (!key) return;
      const list = map.get(key) ?? [];
      list.push(index);
      map.set(key, list);
    });

    return map;
  }

  private parseMermaid(mermaidCode: string) {
    const lines = mermaidCode.split('\n').map((line) => line.trim());
    const idToLabel = new Map<string, string>();
    const edges: Array<{ from: string; to: string }> = [];

    for (const line of lines) {
      if (!line || line.startsWith('%%')) continue;
      if (line.startsWith('graph')) continue;
      if (line.startsWith('classDef') || line.startsWith('class ')) continue;
      if (line.startsWith('style') || line.startsWith('linkStyle')) continue;

      const nodeRegex = /([A-Za-z0-9_]+)\s*([\[\(\{])([^\]\)\}]+)([\]\)\}])/g;
      let nodeMatch: RegExpExecArray | null;
      while ((nodeMatch = nodeRegex.exec(line))) {
        const id = nodeMatch[1];
        const label = nodeMatch[3].trim();
        if (id && label && !idToLabel.has(id)) {
          idToLabel.set(id, label);
        }
      }

      if (!line.includes('--')) continue;

      const edgeMatch = line.match(/([A-Za-z0-9_]+)\s*--.*?([A-Za-z0-9_]+)/);
      if (!edgeMatch) continue;

      const fromId = edgeMatch[1];
      const toId = edgeMatch[2];
      const fromLabel = idToLabel.get(fromId) ?? fromId;
      const toLabel = idToLabel.get(toId) ?? toId;
      edges.push({ from: fromLabel, to: toLabel });
    }

    return { edges };
  }

  private normalizeLabel(value: string) {
    return value.replace(/\s+/g, ' ').trim().toLowerCase();
  }
}
