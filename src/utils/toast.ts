export interface ToastEventDetail {
  message: string;
  durationMs?: number;
}

export function showToast(message: string, durationMs = 3400): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<ToastEventDetail>('rvp:toast', {
      detail: { message, durationMs },
    })
  );
}
