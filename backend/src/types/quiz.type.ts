export interface RawQuizQuestion {
  subject?: string;
  topic?: string;
  concept?: string;
  difficulty?: string;
  stem?: string;
  choices?: Array<{
    id?: string;
    label?: string;
    text?: string;
    helper?: string;
  }>;
  answer?: string;
}
