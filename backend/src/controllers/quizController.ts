import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Prisma } from '@prisma/client';
import { QuizService } from '../services/quizService.js';
import { QuizGenerationRequestSchema, type QuizQuestionResponse } from '../schemas/quiz.js';
import { ZodError } from 'zod';

interface GenerateQuizRequestBody {
  documentId: string;
  count?: number;
  difficulty?: 'Foundation' | 'Core' | 'Challenge';
}

interface QuizIdParams {
  quizId: string;
}

interface ShareQuizRequestBody {
  userIds: string[];
}

interface CompleteQuizRequestBody {
  score: number;
  totalQuestions: number;
}

type QuizWithRelations = Prisma.QuizGetPayload<{
  include: {
    doc: { select: { fileName: true } };
    questions: { include: { choices: true } };
    assignments: {
      where: { studentId: string };
      select: { studentId: true; completedAt: true };
    };
  };
}> & {
  sharedWith?: string[];
};

type QuizShareRecord = Prisma.QuizGetPayload<{
  select: { quizId: true; userId: true; sharedWith: true };
}>;

type SharedQuizAssignmentRecord = Prisma.QuizAssignmentGetPayload<{
  include: {
    quiz: {
      include: {
        user: { select: { userName: true; email: true } };
        doc: { select: { fileName: true } };
      };
    };
  };
}>;

type TeacherQuizProgressRecord = Prisma.QuizGetPayload<{
  include: {
    doc: { select: { fileName: true } };
    assignments: {
      select: {
        studentId: true;
        assignedAt: true;
        completedAt: true;
        score: true;
        totalQuestions: true;
        student: {
          select: { userName: true; email: true };
        };
      };
    };
  };
}>;

export class QuizController {
  private quizService: QuizService | null;

  constructor() {
    this.quizService = null;
  }

  // generate quiz questions from a document
  async generateQuiz(request: FastifyRequest, reply: FastifyReply) {
    try {
      // Validate request body
      const body = request.body as GenerateQuizRequestBody;
      const validatedInput = QuizGenerationRequestSchema.parse(body);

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
      this.quizService = new QuizService();

      // Generate quiz questions
      request.log.info(`Generating ${validatedInput.count} quiz questions for document ${validatedInput.documentId}`);

      const questions = await this.quizService.generateQuiz(
        userId,
        validatedInput.documentId,
        document.fileName,
        validatedInput.count,
        validatedInput.difficulty
      );

      const quizDifficulty = validatedInput.difficulty || 'Core';

      const quizId = await this.quizService.persistQuiz(
        request.server.prisma,
        userId,
        validatedInput.documentId,
        quizDifficulty,
        questions
      );

      // Add sequential IDs for frontend
      const questionsWithIds: QuizQuestionResponse[] = questions.map((question, index) => ({
        ...question,
        id: index + 1
      }));

      return reply.send({
        success: true,
        data: {
          quizId,
          persisted: true,
          questions: questionsWithIds,
          count: questionsWithIds.length,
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

      request.log.error({ error }, 'Error generating quiz');
      return reply.code(500).send({
        success: false,
        message: `Failed to generate quiz: ${(error as Error).message}`
      });
    }
  }

  async listUserQuizzes(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;

      const quizzes = await request.server.prisma.quiz.findMany({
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
        data: quizzes.map((quiz) => ({
          quizId: quiz.quizId,
          documentId: quiz.documentId,
          documentName: quiz.doc.fileName,
          difficulty: quiz.difficulty,
          createdAt: quiz.createdAt
        }))
      });
    } catch (error) {
      request.log.error({ error }, 'Error listing quizzes');
      return reply.code(500).send({
        success: false,
        message: 'Failed to list quizzes'
      });
    }
  }

  async getQuizById(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;
      const params = request.params as QuizIdParams;

      const quiz = (await request.server.prisma.quiz.findUnique({
        where: { quizId: params.quizId },
        include: {
          doc: {
            select: { fileName: true }
          },
          questions: {
            include: { choices: true },
            orderBy: { questionId: 'asc' }
          },
          assignments: {
            where: { studentId: userId },
            select: {
              studentId: true,
              completedAt: true
            }
          }
        }
      })) as QuizWithRelations | null;

      if (!quiz) {
        return reply.code(404).send({
          success: false,
          message: 'Quiz not found'
        });
      }

      // allow access if owner OR in sharedWith array
      const isOwner = quiz.userId === userId;
      const assignment = quiz.assignments[0] ?? null;
      const isAssignedToMe = !!assignment;
      const isSharedWithMe = quiz.sharedWith?.includes(userId);

      if (!isOwner && !isSharedWithMe && !isAssignedToMe) {
        return reply.code(403).send({
          success: false,
          message: 'Access denied: This quiz does not belong to you or is not shared with you'
        });
      }

      const questions = quiz.questions.map((question, index) => ({
        id: index + 1,
        subject: question.subject,
        topic: question.topic,
        concept: question.concept,
        difficulty: question.difficulty,
        stem: question.stem,
        answer: question.answer,
        choices: question.choices.map((choice) => ({
          id: choice.label,
          label: choice.label,
          text: choice.text,
          helper: choice.helper
        }))
      }));

      return reply.send({
        success: true,
        data: {
          quizId: quiz.quizId,
          documentId: quiz.documentId,
          documentName: quiz.doc.fileName,
          difficulty: quiz.difficulty,
          createdAt: quiz.createdAt,
          assignedToMe: isAssignedToMe,
          completedAt: assignment?.completedAt ?? null,
          questions
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error fetching quiz');
      return reply.code(500).send({
        success: false,
        message: 'Failed to fetch quiz'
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
          message: 'No documents found. Please upload a document first to generate quizzes.'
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

  async shareQuiz(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;
      const userRole = request.dbUser.role;
      const params = request.params as QuizIdParams;
      const body = request.body as ShareQuizRequestBody;

      if (userRole !== 'TEACHER') {
        return reply.code(403).send({
          success: false,
          message: 'Only teachers can assign quizzes to students'
        });
      }

      if (!Array.isArray(body.userIds) || body.userIds.length === 0) {
        return reply.code(400).send({
          success: false,
          message: 'Select at least one student'
        });
      }

      // verify quiz ownership
      const quiz = (await request.server.prisma.quiz.findUnique({
        where: { quizId: params.quizId },
        select: {
          quizId: true,
          userId: true,
          sharedWith: true
        }
      })) as QuizShareRecord | null;

      if (!quiz) {
        return reply.code(404).send({
          success: false,
          message: 'Quiz not found'
        });
      }

      if (quiz.userId !== userId) {
        return reply.code(403).send({
          success: false,
          message: 'Access denied: You can only share your own quizzes'
        });
      }

      const students = await request.server.prisma.user.findMany({
        where: {
          userId: { in: body.userIds },
          role: 'STUDENT'
        },
        select: { userId: true }
      });

      const rosterStudentIds = (
        await request.server.prisma.teacherStudent.findMany({
          where: { teacherId: userId },
          select: { studentId: true }
        })
      ).map((entry) => entry.studentId);

      const uniqueRequestedStudentIds = Array.from(new Set(body.userIds));
      const allStudentsAreInRoster =
        uniqueRequestedStudentIds.length > 0 &&
        uniqueRequestedStudentIds.every((studentId) => rosterStudentIds.includes(studentId));

      if (students.length !== uniqueRequestedStudentIds.length || !allStudentsAreInRoster) {
        return reply.code(400).send({
          success: false,
          message: 'Quizzes can only be assigned to students in your roster'
        });
      }

      // merge new userIds with existing sharedWith, avoid duplicates
      const currentSharedWith = quiz.sharedWith || [];
      const studentIds = students.map((student) => student.userId);
      const newSharedWith = Array.from(new Set([...currentSharedWith, ...studentIds]));

      const updatedQuiz = await request.server.prisma.$transaction(async (prisma) => {
        for (const studentId of studentIds) {
          await prisma.quizAssignment.upsert({
            where: {
              quizId_studentId: {
                quizId: params.quizId,
                studentId
              }
            },
            create: {
              quizId: params.quizId,
              studentId
            },
            update: {}
          });
        }

        return (await prisma.quiz.update({
          where: { quizId: params.quizId },
          data: {
            sharedWith: newSharedWith
          },
          select: {
            quizId: true,
            sharedWith: true
          }
        })) as QuizShareRecord;
      });

      return reply.send({
        success: true,
        message: `Quiz assigned to ${studentIds.length} student(s)`,
        data: {
          quizId: updatedQuiz.quizId,
          sharedWith: updatedQuiz.sharedWith
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error sharing quiz');
      return reply.code(500).send({
        success: false,
        message: 'Failed to share quiz'
      });
    }
  }

  async getSharedWithMeQuizzes(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;

      const sharedQuizzes = (await request.server.prisma.quizAssignment.findMany({
        where: { studentId: userId },
        include: {
          quiz: {
            include: {
              user: {
                select: { userName: true, email: true }
              },
              doc: {
                select: { fileName: true }
              }
            }
          }
        },
        orderBy: { assignedAt: 'desc' }
      })) as SharedQuizAssignmentRecord[];

      return reply.send({
        success: true,
        data: sharedQuizzes.map((assignment) => ({
          quizId: assignment.quiz.quizId,
          documentId: assignment.quiz.documentId,
          documentName: assignment.quiz.doc.fileName,
          sharedBy: assignment.quiz.user.userName || assignment.quiz.user.email,
          difficulty: assignment.quiz.difficulty,
          createdAt: assignment.quiz.createdAt,
          assignedAt: assignment.assignedAt,
          completedAt: assignment.completedAt
        }))
      });
    } catch (error) {
      request.log.error({ error }, 'Error fetching shared quizzes');
      return reply.code(500).send({
        success: false,
        message: 'Failed to fetch shared quizzes'
      });
    }
  }

  async completeSharedQuiz(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;
      const params = request.params as QuizIdParams;
      const body = request.body as CompleteQuizRequestBody;

      const assignment = await request.server.prisma.quizAssignment.findUnique({
        where: {
          quizId_studentId: {
            quizId: params.quizId,
            studentId: userId
          }
        }
      });

      if (!assignment) {
        return reply.code(404).send({
          success: false,
          message: 'Quiz assignment not found'
        });
      }

      const updatedAssignment = await request.server.prisma.quizAssignment.update({
        where: {
          quizId_studentId: {
            quizId: params.quizId,
            studentId: userId
          }
        },
        data: {
          completedAt: assignment.completedAt ?? new Date(),
          score: assignment.score ?? body.score,
          totalQuestions: assignment.totalQuestions ?? body.totalQuestions
        }
      });

      return reply.send({
        success: true,
        data: {
          quizId: params.quizId,
          completedAt: updatedAssignment.completedAt,
          score: updatedAssignment.score,
          totalQuestions: updatedAssignment.totalQuestions
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error completing shared quiz');
      return reply.code(500).send({
        success: false,
        message: 'Failed to record quiz completion'
      });
    }
  }

  async getTeacherQuizProgress(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;

      if (request.dbUser.role !== 'TEACHER') {
        return reply.code(403).send({
          success: false,
          message: 'Only teachers can access quiz assignment progress'
        });
      }

      const [totalStudents, quizzes] = await Promise.all([
        request.server.prisma.user.count({
          where: {
            studentLinks: {
              some: { teacherId: userId }
            }
          }
        }),
        request.server.prisma.quiz.findMany({
          where: { userId },
          include: {
            doc: {
              select: { fileName: true }
            },
            assignments: {
              select: {
                studentId: true,
                assignedAt: true,
                completedAt: true
                ,
                score: true,
                totalQuestions: true,
                student: {
                  select: {
                    userName: true,
                    email: true
                  }
                }
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        })
      ]);

      const typedQuizzes = quizzes as TeacherQuizProgressRecord[];

      return reply.send({
        success: true,
        data: typedQuizzes.map((quiz) => ({
          quizId: quiz.quizId,
          documentId: quiz.documentId,
          documentName: quiz.doc.fileName,
          difficulty: quiz.difficulty,
          createdAt: quiz.createdAt,
          sharedCount: quiz.assignments.length,
          completedCount: quiz.assignments.filter((assignment) => assignment.completedAt).length,
          totalStudents,
          attempts: quiz.assignments.map((assignment) => ({
            studentId: assignment.studentId,
            studentName: assignment.student.userName || assignment.student.email,
            studentEmail: assignment.student.email,
            assignedAt: assignment.assignedAt,
            completedAt: assignment.completedAt,
            score: assignment.score,
            totalQuestions: assignment.totalQuestions
          }))
        }))
      });
    } catch (error) {
      request.log.error({ error }, 'Error loading teacher quiz progress');
      return reply.code(500).send({
        success: false,
        message: 'Failed to load teacher quiz progress'
      });
    }
  }
}
