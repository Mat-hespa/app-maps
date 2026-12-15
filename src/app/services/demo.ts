import { Injectable, Provider } from '@angular/core';
import { Observable, of } from 'rxjs';
import { delay, tap } from 'rxjs/operators';
import { Place, PlacesService, placeKey } from './places.service';
import { Photo, PhotosService } from './photos.service';
import { compressPhoto } from './image-utils';

/**
 * Modo demonstração: abra o app com ?demo na URL (ex.: http://localhost:4200/mapa?demo).
 * Usa lugares e fotos de exemplo, só na memória: nada é lido nem gravado no Firebase.
 */
export const isDemo = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo');

/** ?demo=lento simula internet lenta, para ver as telas de carregamento. */
const DEMO_DELAY = isDemo && new URLSearchParams(location.search).get('demo') === 'lento' ? 6000 : 250;

const pic = (seed: string, w = 1200, h = 900) => `https://picsum.photos/seed/${seed}/${w}/${h}`;

const DEMO_PHOTOS: Record<string, string[]> = {
  'demo-gramado': ['gramado1', 'gramado2', 'gramado3', 'gramado4', 'gramado5', 'gramado6', 'gramado7'],
  'demo-floripa': ['floripa1', 'floripa2', 'floripa3', 'floripa4'],
  'demo-rio': ['rio1', 'rio2', 'rio3', 'rio4', 'rio5'],
  'demo-ouropreto': ['ouro1', 'ouro2', 'ouro3'],
  'demo-bonito': [],
};

const DEMO_PLACES: Place[] = [
  { _id: 'demo-gramado', name: 'Gramado', description: 'Serra gaúcha no inverno', coordinates: [-29.3787, -50.8737], status: 'visited', visitDate: '2025-07-12', visitDescription: 'Fondue na primeira noite, frio de 3 graus e a gente rindo de tudo. O Lago Negro de manhã cedinho foi a coisa mais bonita da viagem.' },
  { _id: 'demo-floripa', name: 'Florianópolis', description: 'Praias', coordinates: [-27.5954, -48.548], status: 'visited', visitDate: '2025-01-18', visitDescription: 'Pôr do sol na Lagoa da Conceição e sequência de camarão na Barra da Lagoa.' },
  { _id: 'demo-rio', name: 'Rio de Janeiro', description: 'Cidade maravilhosa', coordinates: [-22.9068, -43.1729], status: 'visited', visitDate: '2024-11-02', visitDescription: 'Subimos o Pão de Açúcar no fim da tarde e ficamos até as luzes da cidade acenderem.' },
  { _id: 'demo-ouropreto', name: 'Ouro Preto', description: 'Cidade histórica', coordinates: [-20.3856, -43.5035], status: 'visited', visitDate: '2024-04-20', visitDescription: 'Ladeiras, igrejas douradas e pão de queijo a cada esquina.' },
  { _id: 'demo-bonito', name: 'Bonito', description: 'Flutuação nos rios de água cristalina e a Gruta do Lago Azul.', coordinates: [-21.1261, -56.4836], status: 'planned', plannedDate: '2027-03-15' },
  { _id: 'demo-lisboa', name: 'Lisboa', description: 'Pastel de Belém, Alfama e um fado à noite.', coordinates: [38.7223, -9.1393], status: 'planned', plannedDate: '2027-09-01' },
].map(p => {
  const photos = DEMO_PHOTOS[p._id!] || [];
  return photos.length
    ? { ...p, photoCount: photos.length, coverPhotoId: photos[0], coverThumb: pic(photos[0], 420, 420) }
    : p;
}) as Place[];

@Injectable()
export class DemoPlacesService extends PlacesService {
  override getPlaces(): Observable<Place[]> {
    return of(DEMO_PLACES.map(p => ({ ...p }))).pipe(delay(DEMO_DELAY), tap(p => this.placesSubject.next(p)));
  }
  override createPlace(place: Omit<Place, '_id' | 'createdAt' | 'updatedAt'>): Observable<Place> {
    const created = { ...place, _id: 'demo-' + Date.now() } as Place;
    this.placesSubject.next([created, ...this.placesSubject.value]);
    return of(created);
  }
  override updatePlace(id: string, updates: Record<string, unknown>): Observable<Place> {
    return of(this.applyLocal(id, updates));
  }
  override deletePlace(id: string): Observable<void> {
    this.placesSubject.next(this.placesSubject.value.filter(p => placeKey(p) !== id));
    return of(void 0);
  }
}

@Injectable()
export class DemoPhotosService extends PhotosService {
  private store = new Map<string, Photo[]>();
  private files = new Map<string, string>();

  override async list(place: Place): Promise<Photo[]> {
    const id = placeKey(place);
    if (!this.store.has(id)) {
      this.store.set(id, (DEMO_PHOTOS[id] || []).map((seed, i) => {
        this.files.set(seed, pic(seed, i % 3 === 1 ? 900 : 1400, i % 3 === 1 ? 1200 : 1000));
        return { id: seed, thumb: pic(seed, 420, 420), width: 1200, height: 900, createdAt: '' };
      }));
    }
    return this.store.get(id)!;
  }
  override async full(_place: Place, photoId: string): Promise<string> {
    return this.files.get(photoId) || '';
  }
  override async add(place: Place, files: File[], onProgress?: (d: number, t: number) => void): Promise<Photo[]> {
    const list = [...(await this.list(place))];
    for (let i = 0; i < files.length; i++) {
      onProgress?.(i, files.length);
      const { full, thumb } = await compressPhoto(files[i]);
      const photo = { id: 'up-' + Date.now() + i, thumb: thumb.dataUrl, width: full.width, height: full.height, createdAt: new Date().toISOString() };
      this.files.set(photo.id, full.dataUrl);
      list.push(photo);
    }
    this.store.set(placeKey(place), list);
    const updates: Record<string, unknown> = { photoCount: list.length };
    if (!place.coverPhotoId && list.length) { updates['coverPhotoId'] = list[0].id; updates['coverThumb'] = list[0].thumb; }
    this.places.updatePlace(placeKey(place), updates, true).subscribe();
    return list;
  }
  override async remove(place: Place, photo: Photo): Promise<Photo[]> {
    const list = (await this.list(place)).filter(p => p.id !== photo.id);
    this.store.set(placeKey(place), list);
    const updates: Record<string, unknown> = { photoCount: list.length };
    if (place.coverPhotoId === photo.id) {
      updates['coverPhotoId'] = list[0]?.id;
      updates['coverThumb'] = list[0]?.thumb;
    }
    this.places.updatePlace(placeKey(place), updates, true).subscribe();
    return list;
  }
  override async setCover(place: Place, photo: Photo): Promise<void> {
    this.places.updatePlace(placeKey(place), { coverPhotoId: photo.id, coverThumb: photo.thumb }, true).subscribe();
  }
  override async setCaption(_place: Place, photo: Photo, caption: string): Promise<void> {
    photo.caption = caption;
  }
  override async removeAll(place: Place): Promise<void> {
    this.store.delete(placeKey(place));
  }
}

export const demoProviders: Provider[] = isDemo
  ? [
      { provide: PlacesService, useClass: DemoPlacesService },
      { provide: PhotosService, useClass: DemoPhotosService },
    ]
  : [];
