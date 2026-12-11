import { Request } from 'express';

export interface RequestMeta {
  ipOrigen: string | null;
  userAgent: string | null;
}

export function extractRequestMeta(request: Request): RequestMeta {
  const forwardedFor = request.headers['x-forwarded-for'];
  let ipOrigen: string | null = null;

  if (typeof forwardedFor === 'string' && forwardedFor.trim().length > 0) {
    ipOrigen = forwardedFor.split(',')[0].trim();
  } else if (Array.isArray(forwardedFor) && forwardedFor.length > 0) {
    ipOrigen = forwardedFor[0].trim();
  } else if (typeof request.ip === 'string' && request.ip.length > 0) {
    ipOrigen = request.ip;
  } else if (request.socket.remoteAddress) {
    ipOrigen = request.socket.remoteAddress;
  }

  const rawUserAgent = request.headers['user-agent'];
  const userAgent =
    typeof rawUserAgent === 'string' && rawUserAgent.length > 0
      ? rawUserAgent.slice(0, 500)
      : null;

  return {
    ipOrigen: ipOrigen ? ipOrigen.slice(0, 45) : null,
    userAgent,
  };
}
