import * as L from 'leaflet';
import { Place, placeKey } from '../services/places.service';

export type MapStyle = 'dark' | 'light' | 'satellite';

// Todos gratuitos e sem chave. O "escuro" é o OpenStreetMap com filtro CSS (ver styles.scss).
const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export const TILES: Record<MapStyle, { url: string; attribution: string; label: string; labels?: string }> = {
  dark: { url: OSM, attribution: OSM_ATTR, label: 'Escuro' },
  light: { url: OSM, attribution: OSM_ATTR, label: 'Claro' },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    labels: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Imagens &copy; Esri',
    label: 'Satélite'
  }
};

export const MAP_STYLES: MapStyle[] = ['dark', 'light', 'satellite'];

export function savedMapStyle(): MapStyle {
  const s = localStorage.getItem('mapStyle') as MapStyle;
  return MAP_STYLES.includes(s) ? s : 'dark';
}

/** Aplica o estilo ao mapa e devolve as camadas criadas (para remover depois). */
export function applyMapStyle(map: L.Map, style: MapStyle, previous: L.TileLayer[] = []): L.TileLayer[] {
  previous.forEach(layer => layer.remove());
  const t = TILES[style];
  const layers = [L.tileLayer(t.url, { maxZoom: 19, attribution: t.attribution }).addTo(map)];
  if (t.labels) layers.push(L.tileLayer(t.labels, { maxZoom: 19 }).addTo(map));
  map.getContainer().dataset['style'] = style;
  return layers;
}

const HEART = '<path d="M12 21s-7-4.6-9.3-9C1.2 8.9 3 5 6.7 5c2 0 3.4 1.1 4.3 2.4h2C13.9 6.1 15.3 5 17.3 5 21 5 22.8 8.9 21.3 12 19 16.4 12 21 12 21z" fill="currentColor"/>';
const PLANE = '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" fill="currentColor"/>';

/** Pin no estilo do app: foto de capa, coração (visitado) ou avião (planejado). */
export function pinIcon(place: Pick<Place, 'status' | 'coverThumb'>, active = false, extraClass = ''): L.DivIcon {
  const cls = (active ? ' is-active' : '') + (extraClass ? ' ' + extraClass : '');
  if (place.status === 'visited' && place.coverThumb) {
    return L.divIcon({
      className: 'trip-pin-wrap',
      html: `<div class="trip-pin trip-pin--photo${cls}"><img src="${place.coverThumb}" alt=""></div>`,
      iconSize: [48, 56],
      iconAnchor: [24, 56]
    });
  }
  const visited = place.status === 'visited';
  return L.divIcon({
    className: 'trip-pin-wrap',
    html: `<div class="trip-pin trip-pin--${visited ? 'visited' : 'planned'}${cls}"><svg viewBox="0 0 24 24">${visited ? HEART : PLANE}</svg></div>`,
    iconSize: [36, 44],
    iconAnchor: [18, 44]
  });
}

/** Rota entre os lugares visitados, em ordem de data. */
export function drawRoute(layer: L.LayerGroup, places: Place[]): void {
  const route = places
    .filter(p => p.status === 'visited')
    .sort((a, b) => (a.visitDate || '').localeCompare(b.visitDate || ''))
    .map(p => p.coordinates);
  if (route.length < 2) return;
  L.polyline(route, { color: '#ff6b6b', weight: 6, opacity: 0.12, lineCap: 'round', interactive: false }).addTo(layer);
  L.polyline(route, {
    color: '#ff6b6b', weight: 2, opacity: 0.85, dashArray: '2 8', lineCap: 'round',
    className: 'route-line', interactive: false
  }).addTo(layer);
}

export { placeKey };
