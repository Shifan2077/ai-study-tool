import type { FastifyRequest, FastifyReply } from 'fastify';
import { UserRoleSchema } from '../schemas/auth.js';

interface UserSearchQuery {
  query: string;
  limit?: number;
  role?: string;
}

interface AddTeacherStudentsBody {
  studentIds: string[];
}

interface TeacherStudentParams {
  studentId: string;
}

export class UserController {
  // search users by email or name
  // GET /users/search?query=john&limit=10
  async searchUsers(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { query, limit = 10, role } = request.query as UserSearchQuery;

      // validate query
      if (!query || query.trim().length < 2) {
        return reply.code(400).send({
          success: false,
          message: 'Query must be at least 2 characters'
        });
      }

      // set limit
      const safeLimit = Math.min(parseInt(String(limit)) || 10, 10);
      const currentUserId = request.dbUser.userId;
      const parsedRole = role ? UserRoleSchema.safeParse(role.toUpperCase()) : null;
      const roleFilter = parsedRole?.success ? parsedRole.data : undefined;
      const teacherStudentIds =
        request.dbUser.role === 'TEACHER' && roleFilter === 'STUDENT'
          ? (
              await request.server.prisma.teacherStudent.findMany({
                where: { teacherId: currentUserId },
                select: { studentId: true }
              })
            ).map((entry) => entry.studentId)
          : null;

      // search by email (case-insensitive) or userName
      const users = await request.server.prisma.user.findMany({
        where: {
          AND: [
            { NOT: { userId: currentUserId } },
            ...(roleFilter ? [{ role: roleFilter }] : []),
            ...(teacherStudentIds ? [{ userId: { in: teacherStudentIds } }] : []),
            {
              OR: [
                {
                  email: {
                    contains: query,
                    mode: 'insensitive'
                  }
                },
                {
                  userName: {
                    contains: query,
                    mode: 'insensitive'
                  }
                }
              ]
            }
          ]
        },
        select: {
          userId: true,
          email: true,
          userName: true,
          role: true
        },
        take: safeLimit
      });

      return reply.send({
        success: true,
        data: users.map((user) => ({
          userId: user.userId,
          email: user.email,
          userName: user.userName || user.email,
          role: user.role
        }))
      });
    } catch (error) {
      request.log.error({ error }, 'Error searching users');
      return reply.code(500).send({
        success: false,
        message: 'Failed to search users'
      });
    }
  }

  async getTeacherStudents(request: FastifyRequest, reply: FastifyReply) {
    try {
      if (request.dbUser.role !== 'TEACHER') {
        return reply.code(403).send({
          success: false,
          message: 'Only teachers can access student roster'
        });
      }

      const roster = await request.server.prisma.teacherStudent.findMany({
        where: { teacherId: request.dbUser.userId },
        include: {
          student: {
            select: {
              userId: true,
              email: true,
              userName: true,
              role: true
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      });

      return reply.send({
        success: true,
        data: roster.map((entry) => ({
          userId: entry.student.userId,
          email: entry.student.email,
          userName: entry.student.userName || entry.student.email,
          role: entry.student.role,
          addedAt: entry.createdAt
        }))
      });
    } catch (error) {
      request.log.error({ error }, 'Error loading teacher students');
      return reply.code(500).send({
        success: false,
        message: 'Failed to load teacher students'
      });
    }
  }

  async searchAvailableStudents(request: FastifyRequest, reply: FastifyReply) {
    try {
      if (request.dbUser.role !== 'TEACHER') {
        return reply.code(403).send({
          success: false,
          message: 'Only teachers can search available students'
        });
      }

      const { query, limit = 10 } = request.query as UserSearchQuery;
      if (!query || query.trim().length < 2) {
        return reply.code(400).send({
          success: false,
          message: 'Query must be at least 2 characters'
        });
      }

      const safeLimit = Math.min(parseInt(String(limit)) || 10, 10);
      const linkedStudentIds = (
        await request.server.prisma.teacherStudent.findMany({
          where: { teacherId: request.dbUser.userId },
          select: { studentId: true }
        })
      ).map((entry) => entry.studentId);

      const students = await request.server.prisma.user.findMany({
        where: {
          role: 'STUDENT',
          userId: { notIn: linkedStudentIds },
          OR: [
            {
              email: {
                contains: query,
                mode: 'insensitive'
              }
            },
            {
              userName: {
                contains: query,
                mode: 'insensitive'
              }
            }
          ]
        },
        select: {
          userId: true,
          email: true,
          userName: true,
          role: true
        },
        take: safeLimit
      });

      return reply.send({
        success: true,
        data: students.map((student) => ({
          userId: student.userId,
          email: student.email,
          userName: student.userName || student.email,
          role: student.role
        }))
      });
    } catch (error) {
      request.log.error({ error }, 'Error searching available students');
      return reply.code(500).send({
        success: false,
        message: 'Failed to search available students'
      });
    }
  }

  async addTeacherStudents(request: FastifyRequest, reply: FastifyReply) {
    try {
      if (request.dbUser.role !== 'TEACHER') {
        return reply.code(403).send({
          success: false,
          message: 'Only teachers can manage student roster'
        });
      }

      const body = request.body as AddTeacherStudentsBody;
      if (!Array.isArray(body.studentIds) || body.studentIds.length === 0) {
        return reply.code(400).send({
          success: false,
          message: 'Select at least one student'
        });
      }

      const students = await request.server.prisma.user.findMany({
        where: {
          userId: { in: body.studentIds },
          role: 'STUDENT'
        },
        select: { userId: true }
      });

      if (students.length !== new Set(body.studentIds).size) {
        return reply.code(400).send({
          success: false,
          message: 'Only valid student accounts can be added'
        });
      }

      await request.server.prisma.$transaction(async (prisma) => {
        for (const student of students) {
          await prisma.teacherStudent.upsert({
            where: {
              teacherId_studentId: {
                teacherId: request.dbUser.userId,
                studentId: student.userId
              }
            },
            create: {
              teacherId: request.dbUser.userId,
              studentId: student.userId
            },
            update: {}
          });
        }
      });

      return reply.send({
        success: true,
        message: `Added ${students.length} student(s) to your roster`
      });
    } catch (error) {
      request.log.error({ error }, 'Error adding teacher students');
      return reply.code(500).send({
        success: false,
        message: 'Failed to add students to roster'
      });
    }
  }

  async removeTeacherStudent(request: FastifyRequest, reply: FastifyReply) {
    try {
      if (request.dbUser.role !== 'TEACHER') {
        return reply.code(403).send({
          success: false,
          message: 'Only teachers can manage student roster'
        });
      }

      const { studentId } = request.params as TeacherStudentParams;

      const teacherId = request.dbUser.userId;

      await request.server.prisma.$transaction(async (prisma) => {
        await prisma.teacherStudent.deleteMany({
          where: {
            teacherId,
            studentId
          }
        });

        const teacherQuizzes = await prisma.quiz.findMany({
          where: { userId: teacherId },
          select: { quizId: true, sharedWith: true }
        });

        await prisma.quizAssignment.deleteMany({
          where: {
            studentId,
            quiz: {
              userId: teacherId
            }
          }
        });

        for (const quiz of teacherQuizzes) {
          if (!quiz.sharedWith.includes(studentId)) {
            continue;
          }

          await prisma.quiz.update({
            where: { quizId: quiz.quizId },
            data: {
              sharedWith: quiz.sharedWith.filter((sharedUserId) => sharedUserId !== studentId)
            }
          });
        }
      });

      return reply.send({
        success: true,
        message: 'Student removed from your roster and unassigned from your quizzes'
      });
    } catch (error) {
      request.log.error({ error }, 'Error removing teacher student');
      return reply.code(500).send({
        success: false,
        message: 'Failed to remove student from roster'
      });
    }
  }
}
