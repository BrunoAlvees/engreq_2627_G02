import type { Request, Response } from 'express';

// The session cookie (task T6): httpOnly (scripts in the page cannot read it), SameSite=Lax (not sent by other sites'
// forms), Secure when the request came over HTTPS (the server is behind Cloudflare and nginx).
export const SESSION_COOKIE = 'fairamap_session';

export function sessionToken(req: Request): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return decodeURIComponent(value.join('='));
  }
  return undefined;
}

const secure = (req: Request) => req.secure || req.headers['x-forwarded-proto'] === 'https';

export function setSessionCookie(req: Request, res: Response, token: string, expiresAt: Date) {
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: secure(req), path: '/', expires: expiresAt });
}

export function clearSessionCookie(req: Request, res: Response) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite: 'lax', secure: secure(req), path: '/' });
}
