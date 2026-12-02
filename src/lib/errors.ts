export class AppError extends Error {
  readonly code: string;
  readonly field?: string;

  constructor(message: string, code: string, field?: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.field = field;
  }
}

export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, 'NOT_FOUND');
  }
}

export class ConflictError extends AppError {
  constructor(message: string, field?: string) {
    super(message, 'CONFLICT', field);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Não autenticado') {
    super(message, 'UNAUTHORIZED');
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Acesso negado') {
    super(message, 'FORBIDDEN');
  }
}

export class InvalidCredentialsError extends AppError {
  constructor(message: string, field?: string) {
    super(message, 'INVALID_CREDENTIALS', field);
  }
}

export class ValidationDomainError extends AppError {
  constructor(message: string, field?: string) {
    super(message, 'VALIDATION_ERROR', field);
  }
}
