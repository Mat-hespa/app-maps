import { Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Place, PlacesService, placeKey, todayIso } from '../services/places.service';
import { Photo, PhotosService } from '../services/photos.service';
import { UiService } from '../shared/ui.service';
import { LoadingService } from '../services/loading.service';
import { countdownLabel, daysUntil, formatDate } from '../shared/format';

@Component({
  selector: 'app-place-sheet',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './place-sheet.html',
  styleUrls: ['./place-sheet.scss']
})
export class PlaceSheet {
  private placesService = inject(PlacesService);
  private photosService = inject(PhotosService);
  private ui = inject(UiService);
  readonly loading = inject(LoadingService);

  @Output() closed = new EventEmitter<void>();
  @Output() deleted = new EventEmitter<void>();
  @ViewChild('track') track?: ElementRef<HTMLDivElement>;
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;

  photos: Photo[] | null = null;
  photosError = false;
  upload: { done: number; total: number } | null = null;
  heroSrc = '';

  editing = false;
  draft = { name: '', text: '', date: '' };
  visitForm: { date: string; text: string } | null = null;
  menuOpen = false;

  lightbox: number | null = null;
  private pendingScroll: number | null = null;
  fullSrc: Record<string, string> = {};
  captionDraft: string | null = null;

  // arrastar para fechar
  dragY = 0;
  private dragStart: number | null = null;

  formatDate = formatDate;
  countdownLabel = countdownLabel;
  daysUntil = daysUntil;

  private _place!: Place;
  get place(): Place { return this._place; }
  @Input({ required: true }) set place(value: Place) { this.setPlace(value); }

  private setPlace(value: Place): void {
    const changed = !this._place || placeKey(this._place) !== placeKey(value);
    this._place = value;
    if (changed) {
      this.photos = null;
      this.photosError = false;
      this.editing = false;
      this.visitForm = null;
      this.menuOpen = false;
      this.lightbox = null;
      this.heroSrc = value.coverThumb || '';
      this.loadPhotos();
    } else if (value.coverThumb && !this.heroSrc) {
      this.heroSrc = value.coverThumb;
    }
    if (value.coverPhotoId) this.loadHero(value);
    else if (!value.coverThumb) this.heroSrc = '';
  }

  get visited(): boolean {
    return this.place.status === 'visited';
  }

  private async loadPhotos(): Promise<void> {
    const forPlace = placeKey(this.place);
    if (this.place.status !== 'visited' && !this.place.photoCount) {
      this.photos = [];
      return;
    }
    try {
      const photos = await this.photosService.list(this.place);
      if (placeKey(this.place) === forPlace) this.photos = photos;
    } catch (err) {
      console.error('Erro ao carregar fotos', err);
      this.photos = [];
      this.photosError = true;
    }
  }

  private async loadHero(place: Place): Promise<void> {
    try {
      const src = await this.photosService.full(place, place.coverPhotoId!);
      if (src && placeKey(this.place) === placeKey(place)) this.heroSrc = src;
    } catch { /* fica a miniatura */ }
  }

  close(): void {
    this.closed.emit();
  }

  // ── Fotos ──────────────────────────────────────────

  pickPhotos(): void {
    this.fileInput?.nativeElement.click();
  }

  async onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []).filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    input.value = '';
    if (!files.length) return;
    this.upload = { done: 0, total: files.length };
    try {
      this.photos = await this.photosService.add(this.place, files, (done, total) => this.upload = { done, total });
      this.ui.toast(files.length === 1 ? 'Foto adicionada ao álbum' : `${files.length} fotos adicionadas ao álbum`);
    } catch (err) {
      console.error('Erro ao enviar fotos', err);
      this.ui.toast('Não consegui salvar as fotos. Veja as regras do Firestore.', 'error', 4500);
      this.photos = await this.photosService.list(this.place).catch(() => this.photos);
    } finally {
      this.upload = null;
    }
  }

  openLightbox(index: number): void {
    this.lightbox = index;
    this.captionDraft = null;
    this.pendingScroll = index;
    this.loadAround(index);
    this.scrollWhenReady(index, 30);
  }

  /** Posiciona o visualizador na foto clicada assim que ele estiver desenhado. */
  private scrollWhenReady(index: number, tries: number): void {
    requestAnimationFrame(() => {
      if (this.pendingScroll !== index) return;
      const el = this.track?.nativeElement;
      if (el && el.clientWidth) {
        el.scrollLeft = index * el.clientWidth;
        if (Math.abs(el.scrollLeft - index * el.clientWidth) < 2) { this.pendingScroll = null; return; }
      }
      if (tries > 0) this.scrollWhenReady(index, tries - 1);
      else this.pendingScroll = null;
    });
  }

  closeLightbox(): void {
    this.lightbox = null;
    this.pendingScroll = null;
    this.captionDraft = null;
  }

  onTrackScroll(): void {
    const el = this.track?.nativeElement;
    if (!el || this.lightbox === null || this.pendingScroll !== null) return;
    const index = Math.round(el.scrollLeft / el.clientWidth);
    if (index !== this.lightbox) {
      this.lightbox = index;
      this.captionDraft = null;
      this.loadAround(index);
    }
  }

  step(delta: number): void {
    const el = this.track?.nativeElement;
    if (!el || this.lightbox === null || !this.photos) return;
    const next = Math.min(this.photos.length - 1, Math.max(0, this.lightbox + delta));
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
  }

  private loadAround(index: number): void {
    if (!this.photos) return;
    for (const i of [index, index + 1, index - 1]) {
      const photo = this.photos[i];
      if (!photo || this.fullSrc[photo.id]) continue;
      this.photosService.full(this.place, photo.id)
        .then(src => { if (src) this.fullSrc[photo.id] = src; })
        .catch(() => {});
    }
  }

  get currentPhoto(): Photo | undefined {
    return this.lightbox === null ? undefined : this.photos?.[this.lightbox];
  }

  async setCover(photo: Photo): Promise<void> {
    await this.photosService.setCover(this.place, photo);
    this.heroSrc = this.fullSrc[photo.id] || photo.thumb;
    this.ui.toast('Nova capa da viagem');
  }

  async deletePhoto(photo: Photo): Promise<void> {
    const ok = await this.ui.confirm({
      title: 'Apagar esta foto?',
      text: 'Ela sai do álbum para sempre.',
      confirmLabel: 'Apagar',
      danger: true
    });
    if (!ok) return;
    try {
      this.photos = await this.photosService.remove(this.place, photo);
      if (!this.photos.length) this.closeLightbox();
      else if (this.lightbox !== null && this.lightbox >= this.photos.length) this.lightbox = this.photos.length - 1;
      this.ui.toast('Foto apagada');
    } catch (err) {
      console.error(err);
      this.ui.toast('Não consegui apagar a foto.', 'error');
    }
  }

  editCaption(photo: Photo): void {
    this.captionDraft = photo.caption || '';
  }

  async saveCaption(photo: Photo): Promise<void> {
    const caption = (this.captionDraft || '').trim();
    this.captionDraft = null;
    if (caption === (photo.caption || '')) return;
    try {
      await this.photosService.setCaption(this.place, photo, caption);
    } catch {
      this.ui.toast('Não consegui salvar a legenda.', 'error');
    }
  }

  // ── Texto / dados do lugar ─────────────────────────

  startEdit(): void {
    this.menuOpen = false;
    this.editing = true;
    this.draft = {
      name: this.place.name,
      text: (this.visited ? this.place.visitDescription : this.place.description) || this.place.description || '',
      date: (this.visited ? this.place.visitDate : this.place.plannedDate) || ''
    };
  }

  async saveEdit(): Promise<void> {
    const updates: Record<string, unknown> = { name: this.draft.name.trim() || this.place.name };
    if (this.visited) {
      updates['visitDescription'] = this.draft.text.trim();
      if (this.draft.date) updates['visitDate'] = this.draft.date;
    } else {
      updates['description'] = this.draft.text.trim();
      if (this.draft.date) updates['plannedDate'] = this.draft.date;
    }
    try {
      await firstValueFrom(this.placesService.updatePlace(placeKey(this.place), updates));
      this.editing = false;
      this.ui.toast('Salvo');
    } catch (err) {
      console.error(err);
      this.ui.toast('Erro ao salvar. Tente de novo.', 'error');
    }
  }

  openVisitForm(): void {
    this.visitForm = { date: todayIso(), text: '' };
  }

  async confirmVisit(): Promise<void> {
    if (!this.visitForm) return;
    try {
      await firstValueFrom(this.placesService.markAsVisited(
        placeKey(this.place),
        this.visitForm.text.trim() || this.place.description,
        this.visitForm.date || todayIso()
      ));
      this.visitForm = null;
      this.photos = this.photos || [];
      this.ui.toast(`${this.place.name} agora faz parte da nossa história 🎉`, 'ok', 3500);
    } catch (err) {
      console.error(err);
      this.ui.toast('Erro ao salvar. Tente de novo.', 'error');
    }
  }

  async moveToPlanned(): Promise<void> {
    this.menuOpen = false;
    const ok = await this.ui.confirm({
      title: `Mover ${this.place.name} para próximos?`,
      text: 'O relato da visita é apagado. As fotos continuam guardadas.',
      confirmLabel: 'Mover'
    });
    if (!ok) return;
    try {
      await firstValueFrom(this.placesService.markAsPlanned(placeKey(this.place)));
      this.ui.toast('Movido para próximos');
    } catch {
      this.ui.toast('Erro ao salvar. Tente de novo.', 'error');
    }
  }

  async deletePlace(): Promise<void> {
    this.menuOpen = false;
    const ok = await this.ui.confirm({
      title: `Apagar ${this.place.name}?`,
      text: this.place.photoCount
        ? `O lugar e as ${this.place.photoCount} fotos do álbum serão apagados para sempre.`
        : 'O lugar será removido do mapa.',
      confirmLabel: 'Apagar',
      danger: true
    });
    if (!ok) return;
    const place = this.place;
    try {
      if (place.photoCount) await this.photosService.removeAll(place);
      await firstValueFrom(this.placesService.deletePlace(placeKey(place)));
      this.deleted.emit();
      this.ui.toast(`${place.name} foi removido`);
    } catch (err) {
      console.error(err);
      this.ui.toast('Erro ao apagar. Tente de novo.', 'error');
    }
  }

  // ── Gestos e teclado ───────────────────────────────

  onGrabDown(ev: PointerEvent): void {
    if (window.innerWidth >= 900) return;
    this.dragStart = ev.clientY;
    (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
  }

  onGrabMove(ev: PointerEvent): void {
    if (this.dragStart === null) return;
    this.dragY = Math.max(0, ev.clientY - this.dragStart);
  }

  onGrabUp(): void {
    if (this.dragStart === null) return;
    this.dragStart = null;
    if (this.dragY > 110) this.close();
    this.dragY = 0;
  }

  @HostListener('window:keydown', ['$event'])
  onKey(ev: KeyboardEvent): void {
    const typing = (ev.target as HTMLElement)?.closest?.('input, textarea');
    if (this.lightbox !== null) {
      if (ev.key === 'ArrowRight' && !typing) this.step(1);
      if (ev.key === 'ArrowLeft' && !typing) this.step(-1);
      if (ev.key === 'Escape') this.closeLightbox();
    } else if (ev.key === 'Escape' && !typing) {
      this.close();
    }
  }
}
