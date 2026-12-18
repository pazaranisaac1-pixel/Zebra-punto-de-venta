import { useEffect, useRef } from 'react';
import { sanitizeBarcode } from '../types/pos';

interface UseBarcodeScannerOptions {
  enabled: boolean;
  onScan: (barcode: string) => void;
  minLength?: number;
  maxInterKeyMs?: number;
}

/**
 * Listens globally for hardware barcode scanners configured in Keyboard Wedge / Zebra DataWedge mode.
 * Zebra TC22 DataWedge emits rapid keystrokes (< 65ms interval) terminated by Enter or Tab.
 */
export function useBarcodeScanner({
  enabled,
  onScan,
  minLength = 3,
  maxInterKeyMs = 65,
}: UseBarcodeScannerOptions): void {
  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      // Ignore regular typing inside inputs unless marked as a dedicated barcode input
      if (isTextInput && !target.dataset.barcodeCapture) {
        return;
      }

      const now = performance.now();
      const delta = now - lastKeyTimeRef.current;

      if (event.key === 'Enter' || event.key === 'Tab') {
        const raw = bufferRef.current;
        bufferRef.current = '';
        lastKeyTimeRef.current = 0;

        const cleaned = sanitizeBarcode(raw);
        if (cleaned.length >= minLength && delta <= maxInterKeyMs * 2) {
          event.preventDefault();
          onScanRef.current(cleaned);
        }
        return;
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (lastKeyTimeRef.current === 0 || delta <= maxInterKeyMs) {
          bufferRef.current += event.key;
        } else {
          bufferRef.current = event.key;
        }
        lastKeyTimeRef.current = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, minLength, maxInterKeyMs]);
}
