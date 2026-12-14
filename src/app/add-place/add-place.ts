import { AfterViewInit, Component, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import * as L from 'leaflet';
import { PlaceData, PLACES_DATABASE, normalizeText } from '../shared/places';
import { PlacesService, Place, todayIso } from '../services/places.service';
import { PhotosService } from '../services/photos.service';
import { UiService } from '../shared/ui.service';
import { isDemo } from '../services/demo';
import { MapStyle, MAP_STYLES, TILES, applyMapStyle, pinIcon, savedMapStyle } from '../shared/map-tiles';
import { countdownLabel } from '../shared/format';

interface Suggestion {
  name: string;
  detail: string;
  coordinates: [number, number];
  icon: string;
  category?: PlaceData['category'];
}

const CATEGORY_ICON: Record<string, string> = {
  beach: '🏖️', mountain: '🏔️', historic: '🏛️', cultural: '🎭', nature: '🌿', city: '🏙️'
};

@Component({
  selector: 'app-add-place',
  templateUrl: './add-place.html',
  styleUrls: ['./add-place.scss'],
  imports: [FormsModule],
  standalone: true
})
export class AddPlace implements AfterViewInit, OnDestroy {
  private router = inject(Router);
  private placesService = inject(PlacesService);
  private photosService = inject(PhotosService);
  private ui = inject(UiService);

  map!: L.Map;
  private marker?: L.Marker;
  private tileLayers: L.TileLayer[] = [];
  private otherPlaces = L.layerGroup();
  mapStyle: MapStyle = savedMapStyle();

  // formulário
  status: 'planned' | 'visited' = 'planned';
  name = '';
  date = '';
  text = '';
  private autoText = '';
  coordinates: [number, number] | null = null;
  locationLabel = '';

  // busca
  query = '';
  suggestions: Suggestion[] = [];
  searching = false;
  showSuggestions = false;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private searchSeq = 0;

  // fotos (só para "já fomos")
  photos: { file: File; url: string }[] = [];
  saving: { step: string } | null = null;
  sheetOpen = true;
  locating = false;

  countdownLabel = countdownLabel;

  get mapStyleLabel(): string {
    return TILES[this.mapStyle].label;
  }

  get canSave(): boolean {
    return !!this.name.trim() && !!this.coordinates && !!this.date && !this.saving;
  }

  ngAfterViewInit(): void {
    this.setDefaultDate();
    this.map = L.map('addPlaceMap', { zoomControl: false, worldCopyJump: true, minZoom: 2 })
      .setView([-14.235, -51.9253], 4);
    this.map.attributionControl.setPrefix(false);
    this.tileLayers = applyMapStyle(this.map, this.mapStyle);
    this.otherPlaces.addTo(this.map);
    this.map.on('click', (e: L.LeafletMouseEvent) => this.onMapClick(e));

    // começa enquadrando os lugares de vocês na parte do mapa que fica visível
    const existing = this.placesService.snapshot;
    if (existing.length) {
      const mobile = window.innerWidth < 900;
      this.map.fitBounds(L.latLngBounds(existing.map(p => p.coordinates)), {
        paddingTopLeft: mobile ? [30, 80] : [440, 80],
        paddingBottomRight: mobile ? [30, window.innerHeight * 0.62] : [60, 60],
        maxZoom: 6,
        animate: false
      });
    }

    // os lugares que vocês já têm aparecem apagados, como referência
    for (const place of existing) {
      L.marker(place.coordinates, {
        icon: pinIcon(place, false, 'trip-pin--small trip-pin--ghost'),
        interactive: false
      }).addTo(this.otherPlaces);
    }
    setTimeout(() => this.map.invalidateSize(), 100);
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
    this.photos.forEach(p => URL.revokeObjectURL(p.url));
    this.map?.remove();
  }

  cycleMapStyle(): void {
    this.mapStyle = MAP_STYLES[(MAP_STYLES.indexOf(this.mapStyle) + 1) % MAP_STYLES.length];
    localStorage.setItem('mapStyle', this.mapStyle);
    this.tileLayers = applyMapStyle(this.map, this.mapStyle, this.tileLayers);
  }

  // ── Busca ──────────────────────────────────────────

  onQueryChange(): void {
    clearTimeout(this.searchTimer);
    const q = this.query.trim();
    if (q.length < 2) {
      this.suggestions = [];
      this.showSuggestions = false;
      return;
    }
    const nq = normalizeText(q);
    this.suggestions = PLACES_DATABASE
      .filter(p => normalizeText(p.name).includes(nq) || normalizeText(p.country).includes(nq)
        || (p.state ? normalizeText(p.state).includes(nq) : false))
      .slice(0, 6)
      .map(p => ({
        name: p.name,
        detail: p.country + (p.state ? ' · ' + p.state : ''),
        coordinates: p.coordinates,
        icon: CATEGORY_ICON[p.category] || '📍',
        category: p.category
      }));
    this.showSuggestions = true;

    // complementa com o OpenStreetMap (qualquer lugar do mundo), esperando a pessoa parar de digitar
    if (q.length >= 3) {
      const seq = ++this.searchSeq;
      this.searchTimer = setTimeout(() => this.searchOnline(q, seq), 450);
    }
  }

  private async searchOnline(q: string, seq: number): Promise<void> {
    this.searching = true;
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&accept-language=pt-BR&q=${encodeURIComponent(q)}`;
      const data: any[] = await fetch(url).then(r => r.json());
      if (seq !== this.searchSeq) return;
      const known = new Set(this.suggestions.map(s => normalizeText(s.name)));
      const online = data
        .map(d => ({
          name: d.name || d.display_name.split(',')[0],
          detail: [d.address?.state, d.address?.country].filter(Boolean).join(' · '),
          coordinates: [parseFloat(d.lat), parseFloat(d.lon)] as [number, number],
          icon: '📍'
        }))
        .filter(s => !known.has(normalizeText(s.name)));
      this.suggestions = [...this.suggestions, ...online].slice(0, 8);
      this.showSuggestions = this.suggestions.length > 0;
    } catch {
      /* sem internet: fica só a lista local */
    } finally {
      if (seq === this.searchSeq) this.searching = false;
    }
  }

  submitSearch(): void {
    if (this.suggestions.length) this.pick(this.suggestions[0]);
  }

  pick(s: Suggestion): void {
    // cancela buscas online ainda pendentes, para a lista não reabrir
    clearTimeout(this.searchTimer);
    this.searchSeq++;
    this.searching = false;
    this.query = s.name;
    this.showSuggestions = false;
    this.name = s.name;
    this.locationLabel = s.detail;
    if ((!this.text.trim() || this.text === this.autoText) && s.category && this.status === 'planned') {
      this.text = this.autoText = this.suggestionText(s.name, s.category);
    }
    this.setLocation(s.coordinates, 10);
    (document.activeElement as HTMLElement)?.blur?.();
  }

  hideSuggestionsSoon(): void {
    setTimeout(() => (this.showSuggestions = false), 180);
  }

  private suggestionText(name: string, category: PlaceData['category']): string {
    const texts: Record<string, string> = {
      beach: `Explorar as praias de ${name}, relaxar e curtir o sol.`,
      mountain: `Conhecer as montanhas de ${name}, fazer trilhas e respirar ar puro.`,
      historic: `Descobrir a história de ${name}: monumentos, museus e ruas antigas.`,
      cultural: `Viver a cultura de ${name}: arte, comida e tradições.`,
      nature: `Explorar a natureza de ${name}.`,
      city: `Conhecer ${name}, os pontos turísticos e os cantinhos escondidos.`
    };
    return texts[category] || '';
  }

  // ── Mapa ───────────────────────────────────────────

  private setLocation(coords: [number, number], zoom?: number): void {
    this.coordinates = coords;
    this.updateMarker();
    const z = zoom ?? Math.max(this.map.getZoom(), 8);
    // no celular o painel cobre a parte de baixo: sobe o ponto
    const mobile = window.innerWidth < 900;
    const offset = mobile ? L.point(0, this.sheetOpen ? window.innerHeight * 0.22 : 60) : L.point(-210, 0);
    const target = this.map.unproject(this.map.project(coords, z).add(offset), z);
    this.map.flyTo(target, z, { duration: 0.8 });
  }

  private updateMarker(): void {
    if (!this.coordinates) return;
    this.marker?.remove();
    this.marker = L.marker(this.coordinates, {
      icon: pinIcon({ status: this.status }, true, 'trip-pin--new'),
      draggable: true,
      zIndexOffset: 5000
    }).addTo(this.map);
    this.marker.on('dragend', () => {
      const ll = this.marker!.getLatLng();
      this.coordinates = [ll.lat, ll.lng];
      this.reverseGeocode(ll.lat, ll.lng, false);
    });
  }

  private onMapClick(e: L.LeafletMouseEvent): void {
    this.showSuggestions = false;
    this.coordinates = [e.latlng.lat, e.latlng.lng];
    this.updateMarker();
    this.reverseGeocode(e.latlng.lat, e.latlng.lng, !this.name.trim());
  }

  private async reverseGeocode(lat: number, lon: number, fillName: boolean): Promise<void> {
    try {
      const data = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&accept-language=pt-BR&lat=${lat}&lon=${lon}`)
        .then(r => r.json());
      const a = data?.address || {};
      const place = a.city || a.town || a.village || a.municipality || a.state || a.country || 'Local selecionado';
      this.locationLabel = [a.state, a.country].filter(Boolean).join(' · ');
      if (fillName) {
        this.name = place;
        this.query = place;
      }
    } catch {
      if (fillName) this.name = 'Local selecionado';
    }
  }

  useMyLocation(): void {
    if (!navigator.geolocation) {
      this.ui.toast('Este aparelho não informa a localização.', 'error');
      return;
    }
    this.locating = true;
    navigator.geolocation.getCurrentPosition(
      pos => {
        this.locating = false;
        const coords: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        this.setLocation(coords, 12);
        this.reverseGeocode(coords[0], coords[1], !this.name.trim());
      },
      () => {
        this.locating = false;
        this.ui.toast('Não consegui pegar sua localização.', 'error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  // ── Formulário ─────────────────────────────────────

  setStatus(status: 'planned' | 'visited'): void {
    if (this.status === status) return;
    this.status = status;
    if (status === 'visited') this.date = todayIso();
    else this.setDefaultDate();
    // texto sugerido automaticamente é de "planos": some ao trocar para "já fomos"
    if (status === 'visited' && this.autoText && this.text === this.autoText) this.text = '';
    this.updateMarker();
  }

  private setDefaultDate(): void {
    const d = new Date(Date.now() + 30 * 86_400_000);
    this.date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  onPhotos(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files || []).filter(f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    input.value = '';
    this.photos = [...this.photos, ...files.map(file => ({ file, url: URL.createObjectURL(file) }))];
  }

  removePhoto(index: number): void {
    URL.revokeObjectURL(this.photos[index].url);
    this.photos = this.photos.filter((_, i) => i !== index);
  }

  async onSubmit(): Promise<void> {
    if (!this.canSave || !this.coordinates) return;
    const visited = this.status === 'visited';
    const text = this.text.trim();
    const data: Omit<Place, '_id' | 'createdAt' | 'updatedAt'> = visited
      ? {
          name: this.name.trim(),
          description: text || `Nossa viagem para ${this.name.trim()}`,
          visitDescription: text,
          coordinates: this.coordinates,
          status: 'visited',
          visitDate: this.date
        }
      : {
          name: this.name.trim(),
          description: text || `Conhecer ${this.name.trim()}`,
          coordinates: this.coordinates,
          status: 'planned',
          plannedDate: this.date
        };

    this.saving = { step: 'Salvando lugar…' };
    try {
      const created = await new Promise<Place>((resolve, reject) =>
        this.placesService.createPlace(data).subscribe({ next: resolve, error: reject }));

      if (visited && this.photos.length) {
        try {
          await this.photosService.add(created, this.photos.map(p => p.file), (done, total) => {
            this.saving = { step: `Enviando foto ${Math.min(done + 1, total)} de ${total}…` };
          });
        } catch (err) {
          console.error('Erro ao enviar fotos', err);
          this.ui.toast('O lugar foi salvo, mas as fotos não. Tente de novo pelo álbum.', 'error', 5000);
        }
      }

      this.ui.toast(visited ? `${data.name} entrou para a nossa história 🤍` : `${data.name} está nos nossos planos ✈️`, 'ok', 3200);
      this.router.navigateByUrl(isDemo ? '/mapa?demo' : '/mapa');
    } catch (err) {
      console.error('Erro ao criar lugar:', err);
      this.ui.toast('Erro ao salvar o lugar. Tente novamente.', 'error');
      this.saving = null;
    }
  }

  onCancel(): void {
    this.router.navigateByUrl(isDemo ? '/mapa?demo' : '/mapa');
  }
}
