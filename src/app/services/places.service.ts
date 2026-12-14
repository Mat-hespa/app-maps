import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, from } from 'rxjs';
import { map, tap, finalize } from 'rxjs/operators';
import {
  collection,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  orderBy,
  deleteField
} from 'firebase/firestore';
import { db } from '../firebase.config';
import { LoadingService } from './loading.service';

export interface Place {
  _id?: string;       // Firestore document ID
  id?: string;        // ID legado (compatibilidade)
  name: string;
  description: string;
  image?: string;
  coordinates: [number, number];
  status: 'planned' | 'visited';
  plannedDate?: string;
  visitDate?: string;
  visitDescription?: string;
  /** Miniatura (data URL) da foto de capa: usada no pin e nos cards. */
  coverThumb?: string;
  coverPhotoId?: string;
  photoCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export function placeKey(place: Place): string {
  return place._id || place.id || '';
}

export function todayIso(): string {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

@Injectable({
  providedIn: 'root'
})
export class PlacesService {
  protected readonly COLLECTION = 'places';
  protected placesSubject = new BehaviorSubject<Place[]>([]);
  public places$ = this.placesSubject.asObservable();

  constructor(protected loadingService: LoadingService) {
    this.loadPlaces();
  }

  private docToPlace(docSnap: any): Place {
    const data = docSnap.data();
    return {
      ...data,
      _id: docSnap.id,
      coordinates: data.coordinates as [number, number]
    };
  }

  get snapshot(): Place[] {
    return this.placesSubject.value;
  }

  getPlaces(): Observable<Place[]> {
    this.loadingService.show('Carregando lugares...', 'places');
    const q = query(collection(db, this.COLLECTION), orderBy('createdAt', 'desc'));
    return from(getDocs(q)).pipe(
      map(snapshot => snapshot.docs.map(d => this.docToPlace(d))),
      tap(places => this.placesSubject.next(places)),
      finalize(() => this.loadingService.hide())
    );
  }

  loadPlaces(): void {
    this.getPlaces().subscribe({
      next: (places) => console.log('Lugares carregados:', places.length),
      error: (error) => console.error('Erro ao carregar lugares:', error)
    });
  }

  getPlaceById(id: string): Observable<Place> {
    return from(getDoc(doc(db, this.COLLECTION, id))).pipe(
      map(docSnap => {
        if (!docSnap.exists()) throw new Error('Lugar não encontrado');
        return this.docToPlace(docSnap);
      })
    );
  }

  getPlacesByStatus(status: 'planned' | 'visited'): Observable<Place[]> {
    const q = query(collection(db, this.COLLECTION), where('status', '==', status));
    return from(getDocs(q)).pipe(
      map(snapshot => snapshot.docs.map(d => this.docToPlace(d)))
    );
  }

  createPlace(place: Omit<Place, '_id' | 'createdAt' | 'updatedAt'>): Observable<Place> {
    this.loadingService.show('Salvando lugar...', 'save');
    const now = new Date().toISOString();
    const clean = Object.fromEntries(Object.entries(place).filter(([, v]) => v !== undefined && v !== ''));
    const newPlace = {
      ...clean,
      id: place.id || 'place-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
      createdAt: now,
      updatedAt: now
    } as Place;

    return from(addDoc(collection(db, this.COLLECTION), newPlace)).pipe(
      map(docRef => {
        const created: Place = { ...newPlace, _id: docRef.id };
        this.placesSubject.next([created, ...this.placesSubject.value]);
        return created;
      }),
      finalize(() => this.loadingService.hide())
    );
  }

  updatePlace(id: string, updates: Record<string, unknown>, silent = false): Observable<Place> {
    if (!silent) this.loadingService.show('Atualizando...', 'update');
    const updatedData = { ...updates, updatedAt: new Date().toISOString() };
    const docRef = doc(db, this.COLLECTION, id);

    return from(updateDoc(docRef, updatedData)).pipe(
      map(() => this.applyLocal(id, updatedData)),
      finalize(() => { if (!silent) this.loadingService.hide(); })
    );
  }

  /** Aplica a mudança na lista local (campos deleteField() são removidos). */
  protected applyLocal(id: string, updates: Record<string, unknown>): Place {
    const current = [...this.placesSubject.value];
    const index = current.findIndex(p => p._id === id || p.id === id);
    if (index === -1) throw new Error('Lugar não encontrado localmente');
    const updated: any = { ...current[index] };
    for (const [key, value] of Object.entries(updates)) {
      const isDelete = value !== null && typeof value === 'object' && !Array.isArray(value)
        && (value as any).constructor?.name !== 'Object';
      if (value === undefined || isDelete) delete updated[key];
      else updated[key] = value;
    }
    current[index] = updated;
    this.placesSubject.next(current);
    return updated;
  }

  deletePlace(id: string): Observable<void> {
    this.loadingService.show('Removendo...', 'delete');
    return from(deleteDoc(doc(db, this.COLLECTION, id))).pipe(
      tap(() => {
        const current = this.placesSubject.value;
        this.placesSubject.next(current.filter(p => p._id !== id && p.id !== id));
      }),
      map(() => void 0),
      finalize(() => this.loadingService.hide())
    );
  }

  markAsVisited(id: string, visitDescription: string, visitDate: string = todayIso()): Observable<Place> {
    return this.updatePlace(id, {
      status: 'visited',
      visitDate,
      visitDescription,
      plannedDate: deleteField()
    });
  }

  markAsPlanned(id: string, plannedDate: string = todayIso()): Observable<Place> {
    return this.updatePlace(id, {
      status: 'planned',
      plannedDate,
      visitDate: deleteField(),
      visitDescription: deleteField()
    });
  }

  updateDescription(id: string, description: string, isVisited: boolean = false): Observable<Place> {
    const updates = isVisited ? { visitDescription: description } : { description };
    return this.updatePlace(id, updates);
  }

  get visitedPlaces(): Place[] {
    return this.placesSubject.value.filter(p => p.status === 'visited');
  }

  get plannedPlaces(): Place[] {
    return this.placesSubject.value.filter(p => p.status === 'planned');
  }

  getStats() {
    const places = this.placesSubject.value;
    return {
      total: places.length,
      visited: this.visitedPlaces.length,
      planned: this.plannedPlaces.length,
      percentage: places.length > 0 ? Math.round((this.visitedPlaces.length / places.length) * 100) : 0
    };
  }
}
