import { AfterViewInit, Component, OnDestroy, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import * as L from 'leaflet';
import { Place, PlacesService, placeKey } from '../services/places.service';
import { isDemo } from '../services/demo';
import { applyMapStyle, drawRoute, pinIcon } from '../shared/map-tiles';
import { countdownLabel, daysUntil, distanceKm, formatDate } from '../shared/format';

@Component({
  selector: 'app-home',
  imports: [],
  templateUrl: './home.html',
  styleUrl: './home.scss'
})
export class Home implements AfterViewInit, OnDestroy {
  private router = inject(Router);
  private placesService = inject(PlacesService);
  private sub?: Subscription;
  private map?: L.Map;
  private layer = L.layerGroup();

  readonly status = this.placesService.status;
  stats = { visited: 0, km: 0, photos: 0 };
  covers: Place[] = [];
  nextTrip?: Place;
  lastTrip?: Place;

  countdownLabel = countdownLabel;
  daysUntil = daysUntil;
  formatDate = formatDate;
  placeKey = placeKey;

  ngAfterViewInit(): void {
    // mapa de fundo: só decoração, sem toque/zoom
    this.map = L.map('homeMap', {
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      touchZoom: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      zoomSnap: 0.1
    }).setView([-18, -50], 4);
    applyMapStyle(this.map, 'dark');
    this.layer.addTo(this.map);

    this.sub = this.placesService.places$.subscribe(places => {
      this.compute(places);
      this.drawMap(places);
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.map?.remove();
  }

  private compute(places: Place[]): void {
    const visited = places
      .filter(p => p.status === 'visited')
      .sort((a, b) => (a.visitDate || '').localeCompare(b.visitDate || ''));
    let km = 0;
    for (let i = 1; i < visited.length; i++) km += distanceKm(visited[i - 1].coordinates, visited[i].coordinates);
    this.stats = {
      visited: visited.length,
      km: Math.round(km),
      photos: places.reduce((sum, p) => sum + (p.photoCount || 0), 0)
    };
    // até 3 capas mais recentes para as polaroides
    this.covers = [...visited].reverse().filter(p => p.coverThumb).slice(0, 3);
    this.lastTrip = visited[visited.length - 1];
    this.nextTrip = places
      .filter(p => p.status === 'planned' && p.plannedDate && daysUntil(p.plannedDate) >= 0)
      .sort((a, b) => (a.plannedDate || '').localeCompare(b.plannedDate || ''))[0];
  }

  private drawMap(places: Place[]): void {
    if (!this.map) return;
    this.layer.clearLayers();
    drawRoute(this.layer, places);
    for (const place of places) {
      L.marker(place.coordinates, { icon: pinIcon(place, false, 'trip-pin--small'), interactive: false }).addTo(this.layer);
    }
    if (places.length) {
      const visited = places.filter(p => p.status === 'visited');
      const focus = (visited.length ? visited : places).map(p => p.coordinates);
      const mobile = window.innerWidth < 900;
      this.map.fitBounds(L.latLngBounds(focus), {
        // o conteúdo fica embaixo no celular e à esquerda no computador
        paddingTopLeft: mobile ? [30, 60] : [520, 60],
        paddingBottomRight: mobile ? [30, window.innerHeight * 0.55] : [60, 60],
        maxZoom: 7,
        animate: false
      });
    }
  }

  retry(): void {
    this.placesService.loadPlaces();
  }

  navigateToMap(): void {
    this.router.navigateByUrl(isDemo ? '/mapa?demo' : '/mapa');
  }
}
