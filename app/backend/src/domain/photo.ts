import { randomUUID } from 'node:crypto';
import { DomainError } from './types.js';

// Photos of products and baskets (US1: "with name, short description, photo..."). Until 09/12 a photo was only an
// http(s) address; a producer takes the photo with the phone, so the app uploads it (Bruno, 09/12).
export interface Photo {
  id: string;
  contentType: PhotoType;
  data: Buffer;
}

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];
// The screen shrinks the photo to at most 1600 px before sending it (usually 200 to 500 kB).
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export interface PhotoRepository {
  add(photo: Photo): Promise<void>;
  find(id: string): Promise<Photo | undefined>;
}

// The first bytes of each accepted format: what is stored must really be that image (no SVG or HTML, which a browser
// could run as a page).
const SIGNATURES: Record<PhotoType, (b: Buffer) => boolean> = {
  'image/jpeg': (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) => b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP',
};

export class PhotoService {
  constructor(private readonly repo: PhotoRepository) {}

  async upload(contentType: string | undefined, data: unknown): Promise<{ id: string; url: string }> {
    const type = (contentType ?? '').split(';')[0].trim().toLowerCase();
    if (!(PHOTO_TYPES as readonly string[]).includes(type)) {
      throw new DomainError(422, 'INVALID_PHOTO', `the photo must be ${PHOTO_TYPES.join(', ')}`);
    }
    if (!Buffer.isBuffer(data) || data.length === 0) throw new DomainError(422, 'INVALID_PHOTO', 'the photo is empty');
    if (data.length > MAX_PHOTO_BYTES) throw new DomainError(422, 'PHOTO_TOO_LARGE', 'the photo is larger than 2 MB');
    if (!SIGNATURES[type as PhotoType](data)) {
      throw new DomainError(422, 'INVALID_PHOTO', `the file is not a ${type} image`);
    }
    const id = randomUUID();
    await this.repo.add({ id, contentType: type as PhotoType, data });
    return { id, url: `/api/photos/${id}` };
  }

  async get(id: string): Promise<Photo> {
    const photo = await this.repo.find(id);
    if (!photo) throw new DomainError(404, 'NOT_FOUND', 'Photo not found');
    return photo;
  }
}
