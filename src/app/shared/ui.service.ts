import { Injectable, signal } from '@angular/core';

export interface Toast { id: number; text: string; kind: 'ok' | 'error' | 'info'; }
export interface ConfirmRequest {
  title: string;
  text?: string;
  confirmLabel?: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
}

/** Avisos (toast) e confirmações no estilo do app, no lugar de alert()/confirm(). */
@Injectable({ providedIn: 'root' })
export class UiService {
  readonly toasts = signal<Toast[]>([]);
  readonly confirmRequest = signal<ConfirmRequest | null>(null);
  private nextId = 1;

  toast(text: string, kind: Toast['kind'] = 'ok', ms = 2800): void {
    const toast = { id: this.nextId++, text, kind };
    this.toasts.update(list => [...list, toast]);
    setTimeout(() => this.toasts.update(list => list.filter(t => t.id !== toast.id)), ms);
  }

  confirm(options: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
    return new Promise(resolve => {
      this.confirmRequest.set({
        ...options,
        resolve: (ok) => { this.confirmRequest.set(null); resolve(ok); }
      });
    });
  }
}
