import { Injectable } from '@angular/core';
import { DiagramNode } from './ai.service';

@Injectable({ providedIn: 'root' })
export class TtsService {

  async generateAudio(
    nodes: DiagramNode[]
  ): Promise<Record<string, string>> {

    // 🔁 Replace with real backend call
    // For now we assume backend generates audio files in /assets/audio

    const audioMap: Record<string, string> = {};

    nodes.forEach(node => {
      audioMap[node.label.toLowerCase()] =
        `/audio/${node.label.toLowerCase()}.mp3`;
    });

    return audioMap;
  }
}
