import type { Photo, PhotoRepository } from '../domain/photo.js';

// In-memory photos for the automated tests.
export class InMemoryPhotoRepository implements PhotoRepository {
  private photos = new Map<string, Photo>();

  async add(photo: Photo) {
    this.photos.set(photo.id, photo);
  }
  async find(id: string) {
    return this.photos.get(id);
  }
}
