import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import * as L from 'leaflet';
import { PlacesService, Place, placeKey } from '../services/places.service';
import { PlaceSheet } from '../place-sheet/place-sheet';
import { isDemo } from '../services/demo';
import { formatDate, daysUntil, countdownLabel, distanceKm } from '../shared/format';
import { MapStyle, MAP_STYLES, TILES, applyMapStyle, savedMapStyle, pinIcon, drawRoute } from '../shared/map-tiles';

type SheetState = 'peek' | 'full' | 'hidden';
type Tab = 'visited' | 'planned' | 'timeline';

@Component({
  selector: 'app-map',
  templateUrl: './map.html',
  styleUrls: ['./map.scss'],
  imports: [CommonModule, PlaceSheet],
  standalone: true,
})
export class Map implements OnInit, OnDestroy {
  private router = inject(Router);
  private placesService = inject(PlacesService);

  map!: L.Map;
  private tileLayers: L.TileLayer[] = [];
  private markerLayer = L.layerGroup();
  private routeLayer = L.layerGroup();
  private placesSubscription?: Subscription;
  private firstFit = true;

  readonly isDemo = isDemo;
  readonly status = this.placesService.status;
  places: Place[] = [];
  visited: Place[] = [];
  planned: Place[] = [];
  timeline: { year: string; places: Place[] }[] = [];
  stats = { visited: 0, planned: 0, km: 0, photos: 0 };
  nextTrip?: Place;

  tab: Tab = 'visited';
  sheet: SheetState = 'peek';
  mapStyle: MapStyle = savedMapStyle();
  selectedId: string | null = null;

  // arrastar o painel
  dragOffset = 0;
  dragging = false;
  private dragStartY = 0;

  formatDate = formatDate;
  countdownLabel = countdownLabel;
  daysUntil = daysUntil;
  placeKey = placeKey;

  get selectedPlace(): Place | undefined {
    return this.places.find(p => placeKey(p) === this.selectedId);
  }

  get mapStyleLabel(): string {
    return TILES[this.mapStyle].label;
  }

  ngOnInit(): void {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    this.initializeMap();
    this.placesSubscription = this.placesService.places$.subscribe(places => {
      this.places = places;
      this.recompute();
      this.updateMapMarkers();
    });
  }

  ngOnDestroy(): void {
    this.placesSubscription?.unsubscribe();
    this.map?.remove();
  }

  private recompute(): void {
    const byVisit = (a: Place, b: Place) => (b.visitDate || '').localeCompare(a.visitDate || '');
    this.visited = this.places.filter(p => p.status === 'visited').sort(byVisit);
    this.planned = this.places
      .filter(p => p.status === 'planned')
      .sort((a, b) => (a.plannedDate || '9999').localeCompare(b.plannedDate || '9999'));

    const groups: Record<string, Place[]> = {};
    for (const p of this.visited) {
      const year = (p.visitDate || '').slice(0, 4) || 'Sem data';
      (groups[year] ||= []).push(p);
    }
    this.timeline = Object.keys(groups).sort().reverse().map(year => ({ year, places: groups[year] }));

    const chronological = [...this.visited].reverse();
    let km = 0;
    for (let i = 1; i < chronological.length; i++) {
      km += distanceKm(chronological[i - 1].coordinates, chronological[i].coordinates);
    }
    this.stats = {
      visited: this.visited.length,
      planned: this.planned.length,
      km: Math.round(km),
      photos: this.places.reduce((sum, p) => sum + (p.photoCount || 0), 0)
    };
    this.nextTrip = this.planned.find(p => p.plannedDate && daysUntil(p.plannedDate) >= 0);

    if (this.tab === 'visited' && !this.visited.length && this.planned.length) this.tab = 'planned';
  }

  // ── Mapa ───────────────────────────────────────────

  initializeMap(): void {
    this.map = L.map('map', {
      zoomControl: false,
      attributionControl: true,
      worldCopyJump: true,
      minZoom: 2
    }).setView([-14.235, -51.9253], 4);
    this.map.attributionControl.setPrefix(false);
    this.applyTiles();
    this.routeLayer.addTo(this.map);
    this.markerLayer.addTo(this.map);
    this.map.on('click', () => {
      if (this.selectedId) this.closePlace();
    });
    setTimeout(() => this.map.invalidateSize(), 100);
  }

  private applyTiles(): void {
    this.tileLayers = applyMapStyle(this.map, this.mapStyle, this.tileLayers);
  }

  cycleMapStyle(): void {
    this.mapStyle = MAP_STYLES[(MAP_STYLES.indexOf(this.mapStyle) + 1) % MAP_STYLES.length];
    localStorage.setItem('mapStyle', this.mapStyle);
    this.applyTiles();
  }

  updateMapMarkers(): void {
    if (!this.map) return;
    this.markerLayer.clearLayers();
    this.routeLayer.clearLayers();

    // planejados por baixo, visitados por cima, o selecionado acima de todos
    const ordered = [...this.planned, ...[...this.visited].reverse()];
    ordered.forEach((place, i) => {
      const selected = placeKey(place) === this.selectedId;
      const marker = L.marker(place.coordinates, {
        icon: pinIcon(place, selected),
        zIndexOffset: selected ? 5000 : (place.status === 'visited' ? 500 + i : i),
        keyboard: true,
        title: place.name
      });
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        this.openPlace(place);
      });
      marker.addTo(this.markerLayer);
    });

    // a rota da nossa história, em ordem de data
    drawRoute(this.routeLayer, this.visited);

    if (this.firstFit && this.places.length) {
      this.firstFit = false;
      this.fitAll(false);
    }
  }

  fitAll(animate = true): void {
    if (!this.places.length) return;
    const bounds = L.latLngBounds(this.places.map(p => p.coordinates));
    this.map.fitBounds(bounds, {
      animate,
      paddingTopLeft: this.isDesktop ? [440, 90] : [40, 120],
      paddingBottomRight: this.isDesktop ? [60, 60] : [40, this.sheet === 'hidden' ? 90 : 300],
      maxZoom: 9
    });
  }

  get isDesktop(): boolean {
    return window.innerWidth >= 900;
  }

  // ── Lugar selecionado ──────────────────────────────

  openPlace(place: Place): void {
    this.selectedId = placeKey(place);
    this.updateMapMarkers();
    const zoom = Math.max(this.map.getZoom(), 11);
    // desloca o alvo para o pin ficar visível ao lado/acima do painel do lugar
    const offset = this.isDesktop ? L.point(-230, 0) : L.point(0, window.innerHeight * 0.29);
    const target = this.map.project(place.coordinates, zoom).add(offset);
    this.map.flyTo(this.map.unproject(target, zoom), zoom, { duration: 0.9 });
  }

  closePlace(): void {
    this.selectedId = null;
    this.updateMapMarkers();
  }

  // ── Painel inferior ────────────────────────────────

  setTab(tab: Tab): void {
    this.tab = tab;
    if (this.sheet === 'hidden') this.sheet = 'peek';
  }

  toggleMapOnly(): void {
    this.sheet = this.sheet === 'hidden' ? 'peek' : 'hidden';
  }

  toggleSheet(): void {
    this.sheet = this.sheet === 'full' ? 'peek' : 'full';
  }

  onHandleDown(ev: PointerEvent): void {
    if (this.isDesktop) return;
    this.dragging = true;
    this.dragStartY = ev.clientY;
    this.dragOffset = 0;
    (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
  }

  onHandleMove(ev: PointerEvent): void {
    if (!this.dragging) return;
    this.dragOffset = ev.clientY - this.dragStartY;
  }

  onHandleUp(): void {
    if (!this.dragging) return;
    this.dragging = false;
    const d = this.dragOffset;
    this.dragOffset = 0;
    if (Math.abs(d) < 6) { this.toggleSheet(); return; }
    if (d < -50) this.sheet = 'full';
    else if (d > 50) this.sheet = this.sheet === 'full' ? 'peek' : 'hidden';
  }

  retry(): void {
    this.placesService.loadPlaces();
  }

  navigateToAddPlace(): void {
    this.router.navigate(['/add-place']);
  }

  goHome(): void {
    this.router.navigate(['/']);
  }
}
