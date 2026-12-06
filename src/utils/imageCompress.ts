export async function compressImageToDataUrl(
  file: File,
  maxDataUrlLength = 44000,
  maxSide = 760
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Faylni o‘qib bo‘lmadi'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Rasmni yuklab bo‘lmadi'));
      img.onload = () => {
        let w = img.width || 1;
        let h = img.height || 1;
        if (w > maxSide || h > maxSide) {
          const ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas mavjud emas'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let quality = 0.76;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > maxDataUrlLength - 5000 && quality > 0.28) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        let scale = 0.72;
        while (dataUrl.length > maxDataUrlLength && scale >= 0.35) {
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.56);
          scale -= 0.14;
        }

        if (dataUrl.length > maxDataUrlLength) {
          reject(new Error('Rasm hajmi juda katta, kichikroq rasm yoki havola kiriting'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function normalizeSafeUrl(raw: string): string {
  const val = raw.trim();
  if (!val) return '';
  if (val.startsWith('data:image/')) {
    return val;
  }
  const lower = val.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:')
  ) {
    return '';
  }
  if (/^https?:\/\//i.test(val)) {
    return val;
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(val)) {
    return `https://${val}`;
  }
  return val;
}
