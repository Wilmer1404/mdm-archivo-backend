import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { EnvConfig } from '../../config/env.validation';

interface ErrorResponseBody {
  success: false;
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
    const isProduction = nodeEnv === 'production';

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let errorName = 'Internal Server Error';
    let message: string | string[] = 'Error interno del servidor';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        errorName = exception.name;
      } else if (isRecord(exceptionResponse)) {
        const rawMessage = exceptionResponse['message'];
        const rawError = exceptionResponse['error'];

        if (Array.isArray(rawMessage)) {
          message = rawMessage.map((item: unknown) => String(item));
        } else if (typeof rawMessage === 'string') {
          message = rawMessage;
        } else {
          message = exception.message;
        }

        if (typeof rawError === 'string') {
          errorName = rawError;
        } else {
          errorName = exception.name;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `Excepción no controlada en ${request.method} ${request.url}: ${exception.message}`,
        exception.stack,
      );
      if (!isProduction) {
        message = exception.message;
      }
    } else {
      this.logger.error(
        `Excepción desconocida en ${request.method} ${request.url}: ${String(exception)}`,
      );
    }

    const body: ErrorResponseBody = {
      success: false,
      statusCode,
      error: errorName,
      message,
      path: request.url,
      timestamp: new Date().toISOString(),
    };

    response.status(statusCode).json(body);
  }
}
