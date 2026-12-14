import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

/**
 * iPhone com o app aberto pelo atalho da tela de início (barra de status translúcida):
 * o iOS informa a altura da janela sem a área do relógio/ilha, e as telas em
 * "position: fixed" terminam antes do fim do vidro, deixando uma faixa embaixo.
 * Aqui medimos quanto falta até o fim real da tela e guardamos em --app-gap;
 * as telas fixas se estendem para baixo nessa medida (0 fora do modo app).
 */
function fixStandaloneHeight(): void {
  const standalone = (navigator as any).standalone === true
    || window.matchMedia('(display-mode: standalone)').matches;
  if (!standalone) return;
  const apply = () => {
    const portrait = window.innerHeight >= window.innerWidth;
    const screenH = portrait
      ? Math.max(screen.height, screen.width)
      : Math.min(screen.height, screen.width);
    const gap = Math.max(0, screenH - window.innerHeight);
    // só corrige diferenças do tamanho da barra de status (evita mexer com teclado aberto etc.)
    document.documentElement.style.setProperty('--app-gap', gap > 0 && gap <= 80 ? `${gap}px` : '0px');
  };
  apply();
  window.addEventListener('resize', apply);
  window.addEventListener('orientationchange', () => setTimeout(apply, 300));
}
fixStandaloneHeight();

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));

// Registro do Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/assets/sw.js')
      .then((registration) => {
        console.log('SW registered: ', registration);
      })
      .catch((registrationError) => {
        console.log('SW registration failed: ', registrationError);
      });
  });
}
