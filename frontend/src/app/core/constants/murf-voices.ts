export interface MurfVoice {
  id: string;
  name: string;
  gender: 'F' | 'M';
  ageGroup: 'Young' | 'Middle-Aged';
  hue: number;
}

export const MURF_VOICES: MurfVoice[] = [
  { id: 'Naomi', name: 'Naomi', gender: 'F', ageGroup: 'Middle-Aged', hue: 140 },
  { id: 'Samantha', name: 'Samantha', gender: 'F', ageGroup: 'Young', hue: 210 },
  { id: 'Michelle', name: 'Michelle', gender: 'F', ageGroup: 'Young', hue: 320 },
  { id: 'Ryan', name: 'Ryan', gender: 'M', ageGroup: 'Young', hue: 35 },
  { id: 'Wayne', name: 'Wayne', gender: 'M', ageGroup: 'Middle-Aged', hue: 260 },
  { id: 'Miles', name: 'Miles', gender: 'M', ageGroup: 'Young', hue: 10 },
  { id: 'Edmund', name: 'Edmund', gender: 'M', ageGroup: 'Young', hue: 180 },
  { id: 'Iris', name: 'Iris', gender: 'F', ageGroup: 'Young', hue: 290 }
// add more voices as needed
];

export const DEFAULT_MURF_VOICE_ID = MURF_VOICES[0].id;

// Note: The available voices may depend on your Murf subscription plan and the specific API endpoints you are using. Always refer to the latest Murf documentation for the most up-to-date list of voices and their corresponding IDs.
// Example of how to use the voices in a component:
// { id: 'Samantha', name: 'Samantha' },
// { id: 'Michelle', name: 'Michelle' },
// { id: 'Ryan', name: 'Ryan' },
// { id: 'Wayne', name: 'Wayne' },
// { id: 'Miles', name: 'Miles' },
// { id: 'Edmund', name: 'Edmund' },
// { id: 'Iris', name: 'Iris' }
