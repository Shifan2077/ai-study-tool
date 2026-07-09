export interface MurfVoice {
  id: string;
  name: string;
}

export const MURF_VOICES: MurfVoice[] = [
  { id: 'Naomi', name: 'Naomi' },
  { id: 'Samantha', name: 'Samantha' },
  { id: 'Michelle', name: 'Michelle' },
  { id: 'Ryan', name: 'Ryan' },
  { id: 'Wayne', name: 'Wayne' },
  { id: 'Miles', name: 'Miles' },
  { id: 'Edmund', name: 'Edmund' },
  { id: 'Iris', name: 'Iris' }
];

export const DEFAULT_MURF_VOICE_ID = MURF_VOICES[0].id;

export function isAllowedMurfVoice(voiceId: string): boolean {
  return MURF_VOICES.some((voice) => voice.id === voiceId);
}
