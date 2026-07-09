import { Injectable } from '@angular/core';
import { openDB, type DBSchema } from 'idb';
import type {
  GenerateQuizResponse,
  QuizDetailResponse,
  QuizSummary,
} from '../quiz/quiz.service';
import type {
  FlashcardDeckDetailResponse,
  FlashcardDeckSummary,
  GenerateFlashcardsResponse,
} from '../flashcard/flashcard.service';

interface AiStudyDb extends DBSchema {
  quizLists: {
    key: string;
    value: QuizSummary[];
  };
  quizDetails: {
    key: string;
    value: QuizDetailResponse['data'];
  };
  flashcardDeckLists: {
    key: string;
    value: FlashcardDeckSummary[];
  };
  flashcardDeckDetails: {
    key: string;
    value: FlashcardDeckDetailResponse['data'];
  };
}

@Injectable({
  providedIn: 'root',
})
export class OfflineDbService {
  private readonly dbPromise = openDB<AiStudyDb>('ai-study-tool', 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('quizLists')) {
        db.createObjectStore('quizLists');
      }
      if (!db.objectStoreNames.contains('quizDetails')) {
        db.createObjectStore('quizDetails');
      }
      if (!db.objectStoreNames.contains('flashcardDeckLists')) {
        db.createObjectStore('flashcardDeckLists');
      }
      if (!db.objectStoreNames.contains('flashcardDeckDetails')) {
        db.createObjectStore('flashcardDeckDetails');
      }
    },
  });

  async setQuizList(list: QuizSummary[]): Promise<void> {
    const db = await this.dbPromise;
    await db.put('quizLists', list, 'default');
  }

  async getQuizList(): Promise<QuizSummary[] | null> {
    const db = await this.dbPromise;
    return (await db.get('quizLists', 'default')) ?? null;
  }

  async setQuizDetail(quizId: string, detail: QuizDetailResponse['data']): Promise<void> {
    const db = await this.dbPromise;
    await db.put('quizDetails', detail, quizId);
  }

  async getQuizDetail(quizId: string): Promise<QuizDetailResponse['data'] | null> {
    const db = await this.dbPromise;
    return (await db.get('quizDetails', quizId)) ?? null;
  }

  async setFlashcardDeckList(list: FlashcardDeckSummary[]): Promise<void> {
    const db = await this.dbPromise;
    await db.put('flashcardDeckLists', list, 'default');
  }

  async getFlashcardDeckList(): Promise<FlashcardDeckSummary[] | null> {
    const db = await this.dbPromise;
    return (await db.get('flashcardDeckLists', 'default')) ?? null;
  }

  async setFlashcardDeckDetail(
    deckId: string,
    detail: FlashcardDeckDetailResponse['data'],
  ): Promise<void> {
    const db = await this.dbPromise;
    await db.put('flashcardDeckDetails', detail, deckId);
  }

  async getFlashcardDeckDetail(
    deckId: string,
  ): Promise<FlashcardDeckDetailResponse['data'] | null> {
    const db = await this.dbPromise;
    return (await db.get('flashcardDeckDetails', deckId)) ?? null;
  }

  async cacheGeneratedQuiz(data: GenerateQuizResponse['data']): Promise<string> {
    const quizId = `generated-${data.timestamp}`;
    const summary: QuizSummary = {
      quizId,
      documentId: data.documentId,
      documentName: data.documentName,
      difficulty: data.difficulty as QuizSummary['difficulty'],
      createdAt: data.timestamp,
    };

    const db = await this.dbPromise;
    const existing = (await db.get('quizLists', 'default')) ?? [];
    const updated = [summary, ...existing.filter((q) => q.quizId !== quizId)];

    await db.put('quizLists', updated, 'default');
    await db.put('quizDetails', { ...summary, questions: data.questions }, quizId);

    return quizId;
  }

  async cacheGeneratedDeck(
    data: GenerateFlashcardsResponse['data'],
  ): Promise<string> {
    const deckId = `generated-${data.timestamp}`;
    const summary: FlashcardDeckSummary = {
      deckId,
      documentId: data.documentId,
      documentName: data.documentName,
      difficulty: data.difficulty,
      createdAt: data.timestamp,
    };

    const db = await this.dbPromise;
    const existing = (await db.get('flashcardDeckLists', 'default')) ?? [];
    const updated = [summary, ...existing.filter((d) => d.deckId !== deckId)];

    await db.put('flashcardDeckLists', updated, 'default');
    await db.put('flashcardDeckDetails', { ...summary, flashcards: data.flashcards }, deckId);

    return deckId;
  }
}
