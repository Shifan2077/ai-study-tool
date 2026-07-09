import { Injectable } from '@angular/core';
import mermaid from 'mermaid';

@Injectable({
  providedIn: 'root'
})
export class MermaidService {

  private initialized = false;

  private init() {
    if (this.initialized) return;

    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'loose',
      theme: 'default'
    });

    this.initialized = true;
  }

  async render(code: string, containerId: string) {
  this.init();

  const { svg } = await mermaid.render(
  'diagramSvg_' + Date.now(),
  code
);

  const el = document.getElementById(containerId);

  if (el) {
    el.innerHTML = svg;

    // 👇 CRITICAL: wait for browser + Mermaid styling
    await new Promise(requestAnimationFrame);
    await new Promise(r => setTimeout(r, 50));
  }
}

}
