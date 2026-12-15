import { useCallback, useState } from 'react';
import { recognizeReceipt, MAX_RECEIPT_FILE_MB, type ReceiptVisionResult } from '../utils/receiptVision';

/** Хук для экрана «Фотосканера чеков»: управляет состоянием распознавания. */
export function useReceiptScanner() {
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState('');
  const [result, setResult] = useState<ReceiptVisionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scan = useCallback(async (file: File): Promise<ReceiptVisionResult | null> => {
    setLoading(true);
    setError(null);
    setResult(null);
    setStep('');
    console.info('[ReceiptScanner] Старт распознавания', {
      name: file.name,
      size: file.size,
      type: file.type,
    });
    try {
      // Ранняя проверка размера, чтобы не гонять тяжёлый PDF через сеть.
      if (file.size > MAX_RECEIPT_FILE_MB * 1024 * 1024) {
        throw new Error(
          `Файл слишком большой (${(file.size / 1024 / 1024).toFixed(1)} МБ). Максимум — ${MAX_RECEIPT_FILE_MB} МБ.`,
        );
      }
      const r = await recognizeReceipt(file, setStep);
      console.info('[ReceiptScanner] Распознавание завершено', {
        merchant: r.merchant,
        items: r.items.length,
        total: r.total,
      });
      setResult(r);
      return r;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      console.error('[ReceiptScanner] Ошибка распознавания', e);
      setError(message);
      return null;
    } finally {
      setLoading(false);
      setStep('');
    }
  }, []);

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setStep('');
  }, []);

  return { loading, step, result, error, scan, reset };
}
