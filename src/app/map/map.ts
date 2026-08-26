import { CommonModule } from '@angular/common';
import { Component, CUSTOM_ELEMENTS_SCHEMA, OnInit, HostListener, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import * as L from 'leaflet';
import { PlacesService, Place } from '../services/places.service';
import { LoadingService } from '../services/loading.service';

@Component({
  selector: 'app-map',
  templateUrl: './map.html',
  styleUrls: ['./map.scss'],
  imports: [CommonModule],
  standalone: true,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class Map implements OnInit, OnDestroy {
  map!: L.Map;
  popup = L.popup();
  markers: L.Marker[] = [];
  activeMenuId: string | null = null;
  showVisited = true;
  showPlanned = true;
  editVisited = false;
  editPlanned = false;

  // Subscription para gerenciar observables
  private placesSubscription?: Subscription;
  
  // Array local para os lugares (será atualizado via subscription)
  places: Place[] = [];

  // Ícones personalizados
  private redIcon = L.divIcon({
    html: `<div style="
      width:22px;height:29px;position:relative;
    ">
      <div style="
        position:absolute;top:0;left:0;
        width:22px;height:22px;
        border-radius:50% 50% 50% 0;
        transform:rotate(-45deg);
        background:#ef4444;
        border:2px solid white;
        box-shadow:0 1px 4px rgba(0,0,0,0.3);
      "></div>
    </div>`,
    className: '',
    iconSize: [22, 29],
    iconAnchor: [11, 29]
  });

  private purpleIcon = L.divIcon({
    html: `<div style="
      width:22px;height:29px;position:relative;
    ">
      <div style="
        position:absolute;top:0;left:0;
        width:22px;height:22px;
        border-radius:50% 50% 50% 0;
        transform:rotate(-45deg);
        background:#8b5cf6;
        border:2px solid white;
        box-shadow:0 1px 4px rgba(0,0,0,0.3);
      "></div>
    </div>`,
    className: '',
    iconSize: [22, 29],
    iconAnchor: [11, 29]
  });

  constructor(
    private router: Router,
    private placesService: PlacesService,
    private loadingService: LoadingService
  ) {}

  ngOnInit(): void {
    // Garantir que a página comece sempre no topo
    this.scrollToTop();
    
    // Inscrever-se para receber atualizações dos lugares
    this.placesSubscription = this.placesService.places$.subscribe(places => {
      this.places = places;
      if (this.map) {
        this.updateMapMarkers();
      }
    });
    
    this.initializeMap();
  }

  ngOnDestroy(): void {
    if (this.placesSubscription) {
      this.placesSubscription.unsubscribe();
    }
  }

  // Método para garantir scroll para o topo
  private scrollToTop(): void {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }

  // Getter para lugares visitados
  get visitedPlaces(): Place[] {
    return this.places.filter(place => place.status === 'visited');
  }

  // Getter para lugares planejados
  get plannedPlaces(): Place[] {
    return this.places.filter(place => place.status === 'planned');
  }

  initializeMap(): void {
    this.map = L.map('map').setView([-14.235, -51.9253], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="http://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(this.map);

    // Força o recálculo do tamanho do mapa
    setTimeout(() => {
      this.map.invalidateSize();
    }, 100);

    this.updateMapMarkers();
  }

  updateMapMarkers(): void {
    if (!this.map) return;

    // Remove marcadores existentes
    this.markers.forEach(marker => marker.remove());
    this.markers = [];

    this.places.forEach((place) => {
      // Seleciona o ícone baseado no status
      const icon = place.status === 'visited' ? this.redIcon : this.purpleIcon;

      // Emoji para o popup
      const statusEmoji = place.status === 'visited' ? '✅' : '📋';
      const statusText = place.status === 'visited' ? 'Visitado' : 'Planejado';
      const statusColor = place.status === 'visited' ? '#10b981' : '#8b5cf6';

      const marker = L.marker(place.coordinates, { icon })
        .addTo(this.map)
        .bindPopup(
          `<div style="min-width:170px;max-width:200px;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text',system-ui,sans-serif;">
            <p style="margin:0 0 6px 0;font-size:15px;font-weight:700;color:rgba(255,255,255,0.95);letter-spacing:-0.02em;line-height:1.2;">${place.name}</p>
            <div style="display:inline-flex;align-items:center;gap:5px;margin-bottom:8px;padding:3px 8px;border-radius:20px;background:${statusColor}22;">
              <div style="width:6px;height:6px;border-radius:50%;background:${statusColor};"></div>
              <span style="font-size:11px;font-weight:600;color:${statusColor};letter-spacing:0.02em;">${statusText.toUpperCase()}</span>
            </div>
            <p style="margin:0 0 8px 0;font-size:12.5px;line-height:1.45;color:rgba(255,255,255,0.5);letter-spacing:-0.01em;">${(place.visitDescription || place.description).substring(0, 80)}${(place.visitDescription || place.description).length > 80 ? '…' : ''}</p>
            <p style="margin:0;font-size:11px;color:rgba(255,255,255,0.3);">${place.visitDate ? 'Visitado em ' + this.formatDate(place.visitDate) : 'Planejado para ' + this.formatDate(place.plannedDate!)}</p>
          </div>`
        );

      this.markers.push(marker);
    });

    // Traçado apenas para lugares visitados (linha vermelha)
    const visitedCoordinates = this.visitedPlaces.map(p => p.coordinates);
    if (visitedCoordinates.length > 1) {
      L.polyline(visitedCoordinates, {
        color: '#ef4444',
        weight: 3,
        opacity: 0.8,
        dashArray: '10, 5'
      }).addTo(this.map);
    }

    // Traçado pontilhado para lugares planejados (linha azul)
    const plannedCoordinates = this.plannedPlaces.map(p => p.coordinates);
    if (plannedCoordinates.length > 1) {
      L.polyline(plannedCoordinates, {
        color: '#7c3aed',
        weight: 2,
        opacity: 0.6,
        dashArray: '5, 10'
      }).addTo(this.map);
    }

    // Ajusta o zoom para mostrar todos os lugares
    if (this.places.length > 0) {
      const group = new L.FeatureGroup(this.markers);
      this.map.fitBounds(group.getBounds().pad(0.1));
    }
  }

  focusPlaceByObject(place: Place) {
    const placeIndex = this.places.findIndex(p => (p._id || p.id) === (place._id || place.id));
    
    // Scroll para o mapa para garantir que esteja visível
    const mapElement = document.getElementById('map');
    if (mapElement) {
      mapElement.scrollIntoView({ 
        behavior: 'smooth', 
        block: 'center' 
      });
    }
    
    // Centralizar o mapa no lugar com um zoom apropriado
    this.map.setView(place.coordinates, 14, { animate: true });

    // Pequeno delay para garantir que o zoom termine antes de abrir o popup
    setTimeout(() => {
      if (placeIndex !== -1) {
        this.markers[placeIndex].openPopup();
      }
    }, 500);
  }

  focusPlannedPlaceByObject(place: Place) {
    this.focusPlaceByObject(place);
  }

  markAsVisited(place: Place, event: Event) {
    event.stopPropagation();

    const visitDescription = prompt(
      `Como foi sua visita a ${place.name}?\n\nConte os detalhes, experiências e impressões:`,
      place.description
    );

    if (visitDescription !== null && visitDescription.trim() !== '') {
      const placeId = place._id || place.id!;
      
      // Loading já será mostrado pelo interceptor HTTP
      this.placesService.markAsVisited(placeId, visitDescription).subscribe({
        next: () => {
          // Mostrar feedback visual de sucesso
          alert(`${place.name} foi marcado como visitado! 🎉`);
        },
        error: (error) => {
          console.error('Erro ao marcar como visitado:', error);
          alert('Erro ao salvar. Tente novamente.');
        }
      });
    }
  }

  markAsPlanned(place: Place, event: Event) {
    event.stopPropagation();

    const confirmChange = confirm(`Deseja mover "${place.name}" de volta para lugares planejados?`);

    if (confirmChange) {
      const placeId = place._id || place.id!;
      
      this.placesService.markAsPlanned(placeId).subscribe({
        next: () => {
          // Sucesso - o observable já atualizará a lista
          alert(`${place.name} foi movido para lugares planejados!`);
        },
        error: (error) => {
          console.error('Erro ao marcar como planejado:', error);
          alert('Erro ao salvar. Tente novamente.');
        }
      });
    }
  }

  editVisitDescription(place: Place, event: Event) {
    event.stopPropagation();

    const newDescription = prompt(
      `Editar descrição da visita a ${place.name}:`,
      place.visitDescription || place.description
    );

    if (newDescription !== null && newDescription.trim() !== '') {
      const placeId = place._id || place.id!;
      
      this.placesService.updateDescription(placeId, newDescription, true).subscribe({
        next: () => {
          // Sucesso - o observable já atualizará a lista
        },
        error: (error) => {
          console.error('Erro ao editar descrição:', error);
          alert('Erro ao salvar. Tente novamente.');
        }
      });
    }
  }

  editPlannedDescription(place: Place, event: Event) {
    event.stopPropagation();

    const newDescription = prompt(
      `Editar descrição do plano para ${place.name}:`,
      place.description
    );

    if (newDescription !== null && newDescription.trim() !== '') {
      const placeId = place._id || place.id!;
      
      this.placesService.updateDescription(placeId, newDescription, false).subscribe({
        next: () => {
          // Sucesso - o observable já atualizará a lista
        },
        error: (error) => {
          console.error('Erro ao editar descrição:', error);
          alert('Erro ao salvar. Tente novamente.');
        }
      });
    }
  }

  deletePlace(place: Place, event: Event) {
    event.stopPropagation();

    const confirmDelete = confirm(`Tem certeza que deseja remover "${place.name}" da sua lista?`);

    if (confirmDelete) {
      const placeId = place._id || place.id!;
      
      this.placesService.deletePlace(placeId).subscribe({
        next: () => {
          // Sucesso - o observable já atualizará a lista
          alert(`${place.name} foi removido da sua lista.`);
        },
        error: (error) => {
          console.error('Erro ao deletar lugar:', error);
          alert('Erro ao deletar. Tente novamente.');
        }
      });
    }
  }

  getStats() {
    return this.placesService.getStats();
  }

  formatDate(dateString: string): string {
    if (!dateString) return '';
    
    // Parse manual para evitar problemas de timezone
    const parts = dateString.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0]);
      const month = parseInt(parts[1]) - 1; // Mês é zero-indexado
      const day = parseInt(parts[2]);
      
      // Criar data local sem conversão de timezone
      const date = new Date(year, month, day);
      return date.toLocaleDateString('pt-BR');
    }
    
    return dateString; // Fallback
  }

  navigateToAddPlace() {
    this.router.navigate(['/add-place']);
  }

  // Métodos para o menu dropdown mobile
  togglePlaceMenu(placeId: string | undefined, event: Event) {
    event.stopPropagation();
    
    if (!placeId) return;
    
    // Sempre fecha outros menus primeiro, depois abre o clicado (se não estava aberto)
    const wasOpen = this.activeMenuId === placeId;
    this.activeMenuId = null;
    if (!wasOpen) {
      this.activeMenuId = placeId;
    }
  }

  closeMenu() {
    this.activeMenuId = null;
  }

  trackByPlace(index: number, place: Place): string {
    return place._id || place.id || index.toString();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event) {
    // Fechar menu quando clicar fora dos dropdowns
    const target = event.target as HTMLElement;
    
    // Não fechar se clicar no botão de menu ou dentro do dropdown
    if (!target.closest('button[title="Opções"]') && 
        !target.closest('.absolute.top-12')) {
      this.activeMenuId = null;
    }
  }
}