export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
  }
}

export class BadRequest extends AppError {
  constructor(message = 'Bad Request') {
    super(message, 400);
  }
}

export class Unauthorized extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
  }
}

export class Forbidden extends AppError {
  constructor(message = 'Resource is forbidden') {
    super(message, 403);
  }
}

export class NotFound extends AppError {
  constructor(message = 'Not found') {
    super(message, 404);
  }
}
