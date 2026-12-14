import { Injectable } from '@angular/core';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  writeBatch,
  deleteField
} from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';
import { db } from '../firebase.config';
import { compressPhoto } from './image-utils';
import { Place, PlacesService, placeKey } from './places.service';

/**
 * Fotos dos lugares, guardadas no próprio Firestore:
 *   places/{id}/photos/{fotoId}      → miniatura + metadados (carrega rápido na grade)
 *   places/{id}/photoFiles/{fotoId}  → imagem grande (só abre no visualizador)
 */
export interface Photo {
  id: string;
  thumb: string;
  width: number;
  height: number;
  caption?: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class PhotosService {
  private cache = new Map<string, Photo[]>();
  private fullCache = new Map<string, string>();

  constructor(protected places: PlacesService) {}

  async list(place: Place): Promise<Photo[]> {
    const id = placeKey(place);
    if (this.cache.has(id)) return this.cache.get(id)!;
    const snap = await getDocs(query(collection(db, 'places', id, 'photos'), orderBy('createdAt', 'asc')));
    const photos = snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Photo, 'id'>) }));
    this.cache.set(id, photos);
    return photos;
  }

  async full(place: Place, photoId: string): Promise<string> {
    const key = placeKey(place) + '/' + photoId;
    if (this.fullCache.has(key)) return this.fullCache.get(key)!;
    const snap = await getDoc(doc(db, 'places', placeKey(place), 'photoFiles', photoId));
    const data = snap.exists() ? (snap.data()['data'] as string) : '';
    if (data) this.fullCache.set(key, data);
    return data;
  }

  /** Comprime e envia as fotos, uma de cada vez (avisa o progresso). */
  async add(place: Place, files: File[], onProgress?: (done: number, total: number) => void): Promise<Photo[]> {
    const id = placeKey(place);
    const current = [...(await this.list(place))];
    const added: Photo[] = [];
    for (let i = 0; i < files.length; i++) {
      onProgress?.(i, files.length);
      const { full, thumb } = await compressPhoto(files[i]);
      const photoRef = doc(collection(db, 'places', id, 'photos'));
      const photo: Photo = {
        id: photoRef.id,
        thumb: thumb.dataUrl,
        width: full.width,
        height: full.height,
        createdAt: new Date().toISOString()
      };
      const batch = writeBatch(db);
      const { id: _omit, ...meta } = photo;
      batch.set(photoRef, meta);
      batch.set(doc(db, 'places', id, 'photoFiles', photo.id), { data: full.dataUrl });
      await batch.commit();
      this.fullCache.set(id + '/' + photo.id, full.dataUrl);
      current.push(photo);
      added.push(photo);
    }
    onProgress?.(files.length, files.length);
    this.cache.set(id, current);

    const updates: Record<string, unknown> = { photoCount: current.length };
    if (!place.coverPhotoId && current.length) {
      updates['coverPhotoId'] = current[0].id;
      updates['coverThumb'] = current[0].thumb;
    }
    await firstValueFrom(this.places.updatePlace(id, updates, true));
    return current;
  }

  async remove(place: Place, photo: Photo): Promise<Photo[]> {
    const id = placeKey(place);
    const batch = writeBatch(db);
    batch.delete(doc(db, 'places', id, 'photos', photo.id));
    batch.delete(doc(db, 'places', id, 'photoFiles', photo.id));
    await batch.commit();
    const current = (await this.list(place)).filter(p => p.id !== photo.id);
    this.cache.set(id, current);

    const updates: Record<string, unknown> = { photoCount: current.length };
    if (place.coverPhotoId === photo.id) {
      if (current.length) {
        updates['coverPhotoId'] = current[0].id;
        updates['coverThumb'] = current[0].thumb;
      } else {
        updates['coverPhotoId'] = deleteField();
        updates['coverThumb'] = deleteField();
      }
    }
    await firstValueFrom(this.places.updatePlace(id, updates, true));
    return current;
  }

  async setCover(place: Place, photo: Photo): Promise<void> {
    await firstValueFrom(this.places.updatePlace(placeKey(place), {
      coverPhotoId: photo.id,
      coverThumb: photo.thumb
    }, true));
  }

  async setCaption(place: Place, photo: Photo, caption: string): Promise<void> {
    const batch = writeBatch(db);
    batch.update(doc(db, 'places', placeKey(place), 'photos', photo.id), { caption });
    await batch.commit();
    photo.caption = caption;
  }

  /** Apaga todas as fotos de um lugar (usado antes de remover o lugar). */
  async removeAll(place: Place): Promise<void> {
    const id = placeKey(place);
    const snap = await getDocs(collection(db, 'places', id, 'photos'));
    for (let i = 0; i < snap.docs.length; i += 200) {
      const batch = writeBatch(db);
      for (const d of snap.docs.slice(i, i + 200)) {
        batch.delete(d.ref);
        batch.delete(doc(db, 'places', id, 'photoFiles', d.id));
      }
      await batch.commit();
    }
    this.cache.delete(id);
  }
}
