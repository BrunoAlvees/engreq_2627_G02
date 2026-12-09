import express, { Router } from 'express';
import { MAX_PHOTO_BYTES, type PhotoService } from '../domain/photo.js';
import { DomainError } from '../domain/types.js';

// POST /api/photos with the image itself as the body (Content-Type image/jpeg, image/png or image/webp) → 201
// { id, url }; the url goes in a product's or basket's photoUrl. GET /api/photos/:id gives the image back.
export function photoRouter(service: PhotoService): Router {
  const router = Router();
  const raw = express.raw({ type: () => true, limit: MAX_PHOTO_BYTES });

  router.post('/photos', (req, res, next) => {
    raw(req, res, (err?: unknown) => {
      if ((err as { type?: string } | undefined)?.type === 'entity.too.large') {
        next(new DomainError(422, 'PHOTO_TOO_LARGE', 'the photo is larger than 2 MB'));
        return;
      }
      if (err) {
        next(err);
        return;
      }
      service
        .upload(req.headers['content-type'], req.body)
        .then((photo) => res.status(201).location(photo.url).json(photo))
        .catch(next);
    });
  });

  router.get('/photos/:id', async (req, res) => {
    const photo = await service.get(req.params.id);
    // A photo never changes (a new one gets a new id), so the browser may keep it; nosniff: only ever an image.
    res
      .type(photo.contentType)
      .set('Cache-Control', 'private, max-age=31536000, immutable')
      .set('X-Content-Type-Options', 'nosniff')
      .send(photo.data);
  });

  return router;
}
