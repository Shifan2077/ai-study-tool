import { type FastifyRequest, type FastifyReply } from 'fastify';
import { ENV } from '../config/env-config.js';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { RAGService } from '../services/RagService.js';
import { DocumentService } from '../services/documentService.js';
import { PaginationQuerySchema } from '../schemas/common.js';

export class DocumentController {
  private ragService: RAGService;
  private s3Client: S3Client;
  private documentService: DocumentService;

  constructor() {
    this.ragService = new RAGService();
    this.s3Client = new S3Client({
      region: ENV.AWS_REGION,
      credentials: {
        accessKeyId: ENV.AWS_S3_ACCESS_KEY_ID,
        secretAccessKey: ENV.AWS_S3_SECRET_ACCESS_KEY
      }
    });
    this.documentService = new DocumentService();
  }

  async uploadDocument(request: FastifyRequest, reply: FastifyReply) {
    try {
      const file = await request.file();

      if (!file) {
        return reply.code(400).send({
          success: false,
          message: 'No file uploaded'
        });
      }

      if (file.mimetype !== 'application/pdf') {
        return reply.code(400).send({
          success: false,
          message: 'Only PDF files are allowed'
        });
      }

      // Get userId from JWT token (you can extract this from request.user after authentication)
      // For now, using a default userId or from query/body
      const userId = request.dbUser.userId;

      // Generate unique filename
      const originalName = file.filename || 'document.pdf';
      const safeName = originalName.replace(/[^a-zA-Z0-9_.-]/g, '_');
      const finalName = `${Date.now()}_${safeName}`;

      // save file to S3 bucket
      const uploadDocumentToS3 = new PutObjectCommand({
        Bucket: ENV.AWS_S3_BUCKET_NAME,
        Key: finalName,
        Body: await file.toBuffer(),
        ContentType: file.mimetype
      });

      await this.s3Client.send(uploadDocumentToS3);
      request.log.info({ filename: finalName }, 'PDF uploaded successfully to S3 bucket');

      // get pre-signed url to access the file in the bucket
      const getDocumentUrl = async (key: string): Promise<string> => {
        const getDocumentCommand = new GetObjectCommand({
          Bucket: ENV.AWS_S3_BUCKET_NAME,
          Key: key
        });
        const documentPathUrl = await getSignedUrl(this.s3Client, getDocumentCommand);
        return documentPathUrl;
      };

      const bucketDocumentPath = await getDocumentUrl(finalName);

      // Process document asynchronously
      const result = await this.ragService.processDocument(bucketDocumentPath, finalName, userId);
      const documentId = result.documentId;

      await request.server.prisma.document.create({
        data: {
          documentId: documentId,
          userId: userId,
          fileName: safeName
        }
      });

      return reply.send({
        success: true,
        message: 'PDF uploaded successfully, saved to database and is being processed',
        data: {
          filename: finalName,
          originalName,
          uploadedAt: new Date().toISOString(),
          fileUrl: `/uploads/pdfs/${finalName}`,
          status: 'processing',
          documentId: documentId
        }
      });
    } catch (err) {
      request.log.error({ err }, 'Error uploading PDF');
      return reply.code(500).send({
        success: false,
        message: 'Internal server error during file upload'
      });
    }
  }

  /**
   * List user's documents with pagination
   * GET /api/v1/users/:userId/documents?page=1&limit=10
   */
  async listUserDocuments(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;

      // Validate query parameters
      const query = request.query as Record<string, unknown>;
      const validationResult = PaginationQuerySchema.safeParse({
        page: query.page ? parseInt(query.page as string) : undefined,
        limit: query.limit ? parseInt(query.limit as string) : undefined
      });

      if (!validationResult.success) {
        return reply.code(400).send({
          success: false,
          message: 'Invalid pagination parameters',
          errors: validationResult.error.errors.map((e) => ({
            field: e.path.join('.'),
            message: e.message
          }))
        });
      }

      const { page = 1, limit = 10 } = validationResult.data;

      const result = await this.documentService.listUserDocuments(userId, page, limit, request.server.prisma);

      return reply.send({
        success: true,
        data: {
          documents: result.documents,
          hasMore: result.hasMore
        }
      });
    } catch (error) {
      request.log.error({ error }, 'Error listing documents');
      return reply.code(500).send({
        success: false,
        message: 'Failed to list documents'
      });
    }
  }

  /**
   * Delete a single document
   * DELETE /api/v1/users/:userId/documents/:documentId
   */
  async deleteDocument(request: FastifyRequest, reply: FastifyReply) {
    try {
      const userId = request.dbUser.userId;
      const params = request.params as { documentId: string };
      const { documentId } = params;

      if (!documentId) {
        return reply.code(400).send({
          success: false,
          message: 'Document ID is required'
        });
      }

      await this.documentService.deleteDocument(documentId, userId, request.server.prisma);

      return reply.send({
        success: true,
        message: 'Document deleted successfully'
      });
    } catch (error) {
      const errorMessage = (error as Error).message;

      if (errorMessage.includes('not found')) {
        return reply.code(404).send({
          success: false,
          message: 'Document not found'
        });
      }

      if (errorMessage.includes('Unauthorized')) {
        return reply.code(403).send({
          success: false,
          message: 'Access denied: This document does not belong to you'
        });
      }

      request.log.error({ error }, 'Error deleting document');
      return reply.code(500).send({
        success: false,
        message: 'Failed to delete document'
      });
    }
  }
}
