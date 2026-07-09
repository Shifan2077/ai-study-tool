import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Prisma } from '@prisma/client';
import { FlashcardService } from '../services/flashcardService.js';
import { GenerateFlashcardsRequestSchema, type FlashcardResponse } from '../schemas/flashcard.js';
import { ZodError } from 'zod';
import type { FlashcardDifficulty } from '../schemas/flashcard.js';

interface GenerateFlashcardsRequestBody {
  documentId: string;
  count?: number;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
}

interface FlashcardDeckIdParams {
  deckId: string;
}

interface ShareFlashcardDeckRequestBody {
  userIds: string[];
}

type FlashcardDeckListRecord = {
  deckId: string;
  documentId: string;
  difficulty: FlashcardDifficulty;
  createdAt: Date;
  doc: { fileName: string };
  user?: { userName: string | null; email: string };
  sharedWith?: string[];
};

type FlashcardCardRecord = {
  cardId: string;
  deck: string;
  subject: string;
  question: string;
  answer: string;
  difficulty: FlashcardDifficulty;
};

type FlashcardDeckDetailRecord = FlashcardDeckListRecord & {
  userId: string;
  sharedWith?: string[];
  flashcards: FlashcardCardRecord[];
};

type FlashcardDeckShareRecord = Prisma.FlashcardDeckGetPayload<{
  select: { deckId: true; userId: true; sharedWith: true };
}>;

type FlashcardSharedListRecord = Prisma.FlashcardDeckGetPayload<{
  include: {
    user: { select: { userName: true; email: true } };
    doc: { select: { fileName: true } };
  };
}>;

type FlashcardDeckQueryClient = {
  findMany: (args: {
    where: { userId: string };
    orderBy: { createdAt: 'desc' };
    include: { doc: { select: { fileName: true } } };
  }) => Promise<FlashcardDeckListRecord[]>;
  findUnique: (args: {
    where: { deckId: string };
    include: {
      doc: { select: { fileName: true } };
      flashcards: { orderBy: { cardId: 'asc' } };
    };
  }) => Promise<FlashcardDeckDetailRecord | null>;
};

export class FlashcardController {
  private flashcardService: FlashcardService | null;

  constructor() {
    // FlashcardService will be initialized with Pinecone client from request
    this.flashcardService = null; // Will be set per request
  }

  /**
   * Generate flashcards from a document
   * POST /api/v1/users/generateFlashcards
   */
  async generateFlashcards(request: FastifyRequest, reply: FastifyReply) {
    try {
      // Validate request body
      const body = request.body as GenerateFlashcardsRequestBody;
      const validatedInput = GenerateFlashcardsRequestSchema.parse(body);

      // Get userId from authenticated user
      const userId = request.dbUser.userId;

      // Get document to retrieve filename
      const document = await request.server.prisma.document.findUnique({
        where: { documentId: validatedInput.documentId }
      });

      if (!document) {
        return reply.code(404).send({
          success: false,
          message: 'Document not found'
        });
      }

      // Verify document belongs to user
      if (document.userId !== userId) {
        return reply.code(403).send({
          success: false,
          message: 'Access denied: This document does not belong to you'
        });
      }

      // Initialize service with Pinecone client
      this.flashcardService = new FlashcardService();

      // Generate flashcards
      request.log.info(`Generating ${validatedInput.count} flashcards for document ${validatedInput.documentId}`);

      const flashcards = await this.flashcardService.generateFlashcards(
        userId,
        validatedInput.documentId,
        document.fileName,
        validatedInput.count,
        validatedInput.difficulty
      );

      const deckDifficulty = validatedInput.difficulty || 'Medium';

      const deckId = await this.flashcardService.storeFlashcards(
        request.server.prisma,
        userId,
        validatedInput.documentId,
        deckDifficulty,
        flashcards
      );

      // Add sequential IDs for frontend
      const flashcardsWithIds: FlashcardResponse[] = flashcards.map((card, index) => ({
        ...card,
        id: index + 1
      }));

      return reply.send({
        success: true,
        data: {
          deckId,
          persisted: true,
          flashcards: flashcardsWithIds,
          count: flashcardsWithIds.length,
          documentId: validatedInput.documentId,
          documentName: document.fileName,
          difficulty: validatedInput.difficulty || 'mixed',
          timestamp: new Date().toISOString()
        }
      });
    } catch (error) {
      if (error instanceof ZodError) {
        return reply.code(400).send({
          success: false,
          message: 'Invalid request data',
          errors: error.errors
        });
      }

      request.log.error({ error }, 'Error generating flashcards');
      return reply.code(500).send({
        success: false,
        message: `Failed to generate flashcards: ${(error as Error).message}`
      });
    }
  }

  async listUserFlashcardDecks(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;

      const prismaFlashcard = request.server.prisma as unknown as {
        flashcardDeck: FlashcardDeckQueryClient;
      };

      const decks = await prismaFlashcard.flashcardDeck.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        include: {
          doc: {
            select: { fileName: true }
          }
        }
      });

      return reply.send({
        success: true,
        data: decks.map((deck) => ({
          deckId: deck.deckId,
          documentId: deck.documentId,
          documentName: deck.doc.fileName,
          difficulty: deck.difficulty,
          createdAt: deck.createdAt
        }))
      });
    } catch (error) {
      request.log.error({ error }, 'Error listing flashcard decks');
      return reply.code(500).send({
        success: false,
        message: 'Failed to list flashcard decks'
      });
    }
  }

  async getFlashcardDeckById(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;
      const params = request.params as FlashcardDeckIdParams;

      const prismaFlashcard = request.server.prisma as unknown as {
        flashcardDeck: FlashcardDeckQueryClient;
      };

      const deck = await prismaFlashcard.flashcardDeck.findUnique({
        where: { deckId: params.deckId },
        include: {
          doc: {
            select: { fileName: true }
          },
          flashcards: {
            orderBy: { cardId: 'asc' }
          }
        }
      });

      if (!deck) {
        return reply.code(404).send({
          success: false,
          message: 'Flashcard deck not found'
        });
      }

      // allow access if owner OR in sharedWith array
      const isOwner = deck.userId === userId;
      const isSharedWithMe = deck.sharedWith?.includes(userId);

      if (!isOwner && !isSharedWithMe) {
        return reply.code(403).send({
          success: false,
          message: 'Access denied: This flashcard deck does not belong to you or is not shared with you'
        });
      }

      const flashcards = deck.flashcards.map((card, index) => ({
        id: index + 1,
        deck: card.deck,
        subject: card.subject,
        question: card.question,
        answer: card.answer,
        difficulty: card.difficulty
      }));

      return reply.send({
        success: true,
        data: {
          deckId: deck.deckId,
          documentId: deck.documentId,
          documentName: deck.doc.fileName,
          difficulty: deck.difficulty,
          createdAt: deck.createdAt,
          flashcards
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error fetching flashcard deck');
      return reply.code(500).send({
        success: false,
        message: 'Failed to fetch flashcard deck'
      });
    }
  }

  /**
   * Validate user has documents
   * Used as a pre-handler middleware
   */
  async validateUserHasDocuments(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;

      const documentCount = await request.server.prisma.document.count({
        where: { userId }
      });

      if (documentCount === 0) {
        return reply.code(400).send({
          success: false,
          message: 'No documents found. Please upload a document first to generate flashcards.'
        });
      }
    } catch (error) {
      request.log.error({ error }, 'Error validating user documents');
      return reply.code(500).send({
        success: false,
        message: 'Failed to validate user documents'
      });
    }
  }

  async shareFlashcardDeck(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;
      const params = request.params as FlashcardDeckIdParams;
      const body = request.body as ShareFlashcardDeckRequestBody;

      // verify deck ownership
      const deck = (await request.server.prisma.flashcardDeck.findUnique({
        where: { deckId: params.deckId },
        select: {
          deckId: true,
          userId: true,
          sharedWith: true
        }
      })) as FlashcardDeckShareRecord | null;

      if (!deck) {
        return reply.code(404).send({
          success: false,
          message: 'Flashcard deck not found'
        });
      }

      if (deck.userId !== userId) {
        return reply.code(403).send({
          success: false,
          message: 'Access denied: You can only share your own flashcard decks'
        });
      }

      // merge new userIds with existing sharedWith, avoid duplicates
      const currentSharedWith = deck.sharedWith || [];
      const newSharedWith = Array.from(new Set([...currentSharedWith, ...body.userIds]));

      // update deck with new sharedWith array
      const updatedDeck = (await request.server.prisma.flashcardDeck.update({
        where: { deckId: params.deckId },
        data: {
          sharedWith: newSharedWith
        },
        select: {
          deckId: true,
          sharedWith: true
        }
      })) as FlashcardDeckShareRecord;

      return reply.send({
        success: true,
        message: `Flashcard deck shared with ${body.userIds.length} user(s)`,
        data: {
          deckId: updatedDeck.deckId,
          sharedWith: updatedDeck.sharedWith
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error sharing flashcard deck');
      return reply.code(500).send({
        success: false,
        message: 'Failed to share flashcard deck'
      });
    }
  }

  async getSharedWithMeFlashcardDecks(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;

      // find all decks where userId is in sharedWith array
      const sharedDecks = (await request.server.prisma.flashcardDeck.findMany({
        where: {
          sharedWith: {
            has: userId
          }
        },
        include: {
          user: {
            select: { userName: true, email: true }
          },
          doc: {
            select: { fileName: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      })) as FlashcardSharedListRecord[];

      return reply.send({
        success: true,
        data: sharedDecks.map((deck) => ({
          deckId: deck.deckId,
          documentId: deck.documentId,
          documentName: deck.doc.fileName,
          sharedBy: deck.user.userName || deck.user.email,
          difficulty: deck.difficulty,
          createdAt: deck.createdAt
        }))
      });
    } catch (error) {
      request.log.error({ error }, 'Error fetching shared flashcard decks');
      return reply.code(500).send({
        success: false,
        message: 'Failed to fetch shared flashcard decks'
      });
    }
  }
}
