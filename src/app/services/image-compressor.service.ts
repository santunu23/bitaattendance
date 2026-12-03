import { Injectable } from '@angular/core';

export interface CompressedImageResult {
  dataUrl: string;
  fileName: string;
  sizeBytes: number;
  sizeKb: number;
}

@Injectable({
  providedIn: 'root'
})
export class ImageCompressorService {
  private readonly targetMaxBytes = 400 * 1024; // 400 KB target
  private readonly hardMaxBytes = 500 * 1024;   // 500 KB hard cap
  private readonly maxDimension = 1280;

  async compressToUnderTarget(file: File): Promise<CompressedImageResult> {
    if (!file.type.startsWith('image/')) {
      throw new Error('অনুগ্রহ করে একটি বৈধ ছবি (Image) সিলেক্ট করুন।');
    }

    const originalDataUrl = await this.readFileAsDataUrl(file);
    const img = await this.loadImage(originalDataUrl);

    let { width, height } = this.calculateDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      this.maxDimension
    );

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas তৈরি করা যায়নি।');
    }

    const qualities = [0.75, 0.65, 0.55, 0.45, 0.35, 0.25];
    let bestDataUrl = '';
    let bestBytes = Number.POSITIVE_INFINITY;

    for (let scaleStep = 0; scaleStep < 3; scaleStep++) {
      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      for (const q of qualities) {
        const candidateUrl = canvas.toDataURL('image/jpeg', q);
        const bytes = this.estimateBase64Bytes(candidateUrl);

        if (bytes < bestBytes) {
          bestBytes = bytes;
          bestDataUrl = candidateUrl;
        }

        if (bytes <= this.targetMaxBytes) {
          return this.buildResult(candidateUrl, file.name, bytes);
        }
      }

      // প্রয়োজনে ডাইমেনশন আরও কমিয়ে চেষ্টা করা
      width = Math.max(480, Math.round(width * 0.8));
      height = Math.max(480, Math.round(height * 0.8));
    }

    if (bestBytes > this.hardMaxBytes) {
      throw new Error('ছবিটি ৫০০ KB-এর নিচে নামানো যায়নি; অনুগ্রহ করে অন্য ছবি দিন।');
    }

    return this.buildResult(bestDataUrl, file.name, bestBytes);
  }

  private buildResult(dataUrl: string, originalName: string, sizeBytes: number): CompressedImageResult {
    const baseName = originalName.replace(/\.[^/.]+$/, '') || 'eod_photo';
    return {
      dataUrl,
      fileName: `${baseName}_compressed.jpg`,
      sizeBytes,
      sizeKb: Math.round(sizeBytes / 1024)
    };
  }

  private calculateDimensions(
    width: number,
    height: number,
    maxDim: number
  ): { width: number; height: number } {
    if (width <= maxDim && height <= maxDim) {
      return { width, height };
    }
    if (width >= height) {
      return {
        width: maxDim,
        height: Math.max(1, Math.round((height * maxDim) / width))
      };
    }
    return {
      width: Math.max(1, Math.round((width * maxDim) / height)),
      height: maxDim
    };
  }

  private estimateBase64Bytes(dataUrl: string): number {
    const base64Part = dataUrl.split(',')[1] || '';
    const padding = (base64Part.match(/=+$/) || [''])[0].length;
    return Math.max(0, Math.floor((base64Part.length * 3) / 4) - padding);
  }

  private readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('ফাইল পড়া যায়নি।'));
      reader.readAsDataURL(file);
    });
  }

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('ছবি লোড করা যায়নি।'));
      img.src = src;
    });
  }
}