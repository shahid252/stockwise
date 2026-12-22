import { describe, expect, it } from 'vitest';
import { pdfFromJpeg, whatsappNumber } from './share-file';

describe('whatsappNumber', () => {
  it('turns local and international numbers into WhatsApp digits', () => {
    expect(whatsappNumber('0300 1112223')).toBe('923001112223');
    expect(whatsappNumber('+92 300-1112223')).toBe('923001112223');
    expect(whatsappNumber('0092 300 1112223')).toBe('923001112223');
    expect(whatsappNumber('3001112223')).toBe('923001112223');
    expect(whatsappNumber('+971 50 123 4567')).toBe('971501234567');
  });
  it('gives nothing for a missing or too short number', () => {
    expect(whatsappNumber(null)).toBeNull();
    expect(whatsappNumber('')).toBeNull();
    expect(whatsappNumber('123')).toBeNull();
  });
});

describe('pdfFromJpeg', () => {
  it('writes a PDF whose cross-reference table points at the real objects', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
    const pdf = pdfFromJpeg(jpeg, 576, 800);
    const text = new TextDecoder('latin1').decode(pdf);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('/Filter /DCTDecode');
    expect(text).toContain('/Width 576 /Height 800');
    const xrefAt = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xrefAt, xrefAt + 4)).toBe('xref');
    const entries = [...text.slice(xrefAt).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    expect(entries).toHaveLength(5);
    entries.forEach((offset, i) => expect(text.slice(offset, offset + 7)).toBe(`${i + 1} 0 obj`));
  });
});
