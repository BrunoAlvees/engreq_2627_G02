import type { PrismaClient } from '@prisma/client';
import type { Photo, PhotoRepository, PhotoType } from '../domain/photo.js';

// Photos in PostgreSQL (table Photo, bytea), so they are backed up with the rest of the data.
export class PrismaPhotoRepository implements PhotoRepository {
  constructor(private readonly db: PrismaClient) {}

  async add(photo: Photo) {
    await this.db.photo.create({ data: { id: photo.id, contentType: photo.contentType, data: new Uint8Array(photo.data) } });
  }
  async find(id: string) {
    const row = await this.db.photo.findUnique({ where: { id } });
    return row ? { id: row.id, contentType: row.contentType as PhotoType, data: Buffer.from(row.data) } : undefined;
  }
}
