import { Router } from 'express';
import { clearSessionCookie, sessionToken, setSessionCookie } from '../access/cookies.js';
import type { AccessService } from '../domain/access.js';

// Task T6: sign in (a session is a resource: POST creates it, DELETE ends it) and "who am I".
export function sessionRouter(access: AccessService): Router {
  const router = Router();

  router.post('/sessions', async (req, res) => {
    const { token, expiresAt, me } = await access.login(req.body ?? {});
    setSessionCookie(req, res, token, expiresAt);
    res.status(201).json(me);
  });
  router.delete('/sessions/current', async (req, res) => {
    await access.logout(sessionToken(req));
    clearSessionCookie(req, res);
    res.status(204).end();
  });
  router.get('/me', async (req, res) => res.json(await access.meFor(sessionToken(req))));
  // Task T7, AC1: a visitor creates their own account (a Person) and is signed in at once (201 with "who am I").
  router.post('/people', async (req, res) => {
    const { token, expiresAt, me } = await access.register(req.body ?? {});
    await access.logout(sessionToken(req)); // a session open in this browser ends: the cookie now has the new one
    setSessionCookie(req, res, token, expiresAt);
    res.status(201).location('/api/me').json(me);
  });

  return router;
}
