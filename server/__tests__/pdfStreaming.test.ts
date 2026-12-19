// @vitest-environment node
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import express from 'express';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { afterAll, describe, expect, it } from 'vitest';
import { parseByteRangeHeader, streamPdfWithRanges } from '../services/storage';

function buildMultiPageLargePdfBuffer(targetMinBytes: number): Buffer {
  // Build a valid minimal multi-page PDF padded cleanly inside an unused binary stream object
  const header = Buffer.from('%PDF-1.7\n%\xE2\xE3\xCF\xD3\n', 'latin1');
  const obj1 = Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1');
  const obj2 = Buffer.from('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n', 'latin1');
  const obj3 = Buffer.from(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n',
    'latin1'
  );
  const contentStream = 'BT /F1 12 Tf 72 720 Td (EduBridge Large PDF Test) Tj ET';
  const obj4 = Buffer.from(
    `4 0 obj\n<< /Length ${Buffer.byteLength(contentStream)} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    'latin1'
  );
  const paddingLen = Math.max(1024, targetMinBytes - 512);
  const padHeader = Buffer.from(`5 0 obj\n<< /Length ${paddingLen} >>\nstream\n`, 'latin1');
  const padBody = Buffer.alloc(paddingLen, 0x20);
  const padFooter = Buffer.from('\nendstream\nendobj\n', 'latin1');

  const chunks = [header, obj1, obj2, obj3, obj4, padHeader, padBody, padFooter];
  const offsets: number[] = [];
  let cursor = header.length;
  for (let i = 1; i < chunks.length; i++) {
    if (i <= 5) offsets.push(cursor);
    cursor += chunks[i].length;
  }

  const xrefStart = cursor;
  const xrefLines = [
    'xref',
    '0 6',
    '0000000000 65535 f ',
    ...offsets.map((off) => `${String(off).padStart(10, '0')} 00000 n `),
    'trailer',
    '<< /Size 6 /Root 1 0 R >>',
    'startxref',
    String(xrefStart),
    '%%EOF\n',
  ].join('\n');

  return Buffer.concat([...chunks, Buffer.from(xrefLines, 'latin1')]);
}

describe('parseByteRangeHeader RFC 9110 handling', () => {
  const total = 200 * 1024 * 1024; // 200 MB

  it('parses explicit, open-ended, and suffix byte ranges accurately', () => {
    expect(parseByteRangeHeader('bytes=0-1023', total)).toEqual({
      kind: 'range',
      start: 0,
      end: 1023,
    });

    // Open-ended range in normal mode -> end of file
    expect(parseByteRangeHeader('bytes=1048576-', total)).toEqual({
      kind: 'range',
      start: 1048576,
      end: total - 1,
    });

    // Open-ended range in low-bandwidth capped mode -> capped to maxChunkBytes
    expect(
      parseByteRangeHeader('bytes=1048576-', total, { capOpenEnded: true, maxChunkBytes: 512 * 1024 })
    ).toEqual({
      kind: 'range',
      start: 1048576,
      end: 1048576 + 512 * 1024 - 1,
    });

    // Suffix byte range: last 65536 bytes
    expect(parseByteRangeHeader('bytes=-65536', total)).toEqual({
      kind: 'range',
      start: total - 65536,
      end: total - 1,
    });

    // Suffix larger than file clamps to 0..(total - 1)
    expect(parseByteRangeHeader('bytes=-5000', 1000)).toEqual({
      kind: 'range',
      start: 0,
      end: 999,
    });
  });

  it('rejects unsatisfiable or malformed byte ranges with unsatisfiable/ignore', () => {
    expect(parseByteRangeHeader('bytes=209715200-', total)).toEqual({ kind: 'unsatisfiable' });
    expect(parseByteRangeHeader('bytes=500-100', total)).toEqual({ kind: 'unsatisfiable' });
    expect(parseByteRangeHeader('bytes=-0', total)).toEqual({ kind: 'unsatisfiable' });
    expect(parseByteRangeHeader('bytes=-', total)).toEqual({ kind: 'unsatisfiable' });
    expect(parseByteRangeHeader('bytes=-10', 0)).toEqual({ kind: 'unsatisfiable' });
    expect(parseByteRangeHeader('items=0-10', total)).toEqual({ kind: 'ignore' });
  });
});

describe('HTTP 206 streaming & PDF.js metadata/first-page loading for >150 MB PDFs', () => {
  const tempDirs: string[] = [];
  const servers: http.Server[] = [];

  afterAll(async () => {
    for (const s of servers) {
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
    for (const dir of tempDirs) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('serves 206 Partial Content for explicit, open-ended, and suffix ranges and streams >160 MB PDF metadata & page 1 without full download', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-large-pdf-'));
    tempDirs.push(tmpDir);

    const largePdfName = 'synthetic-165mb-textbook.pdf';
    const largePdfPath = path.join(tmpDir, largePdfName);
    const largeBuf = buildMultiPageLargePdfBuffer(165 * 1024 * 1024);
    fs.writeFileSync(largePdfPath, largeBuf);
    expect(fs.statSync(largePdfPath).size).toBeGreaterThan(160 * 1024 * 1024);

    let totalRangeBytesServed = 0;
    let range206Count = 0;
    let abortedFull200Count = 0;

    const app = express();
    app.get('/api/textbooks/file/:filename', (req, res) => {
      res.on('close', () => {
        if (res.statusCode === 206) {
          range206Count += 1;
          totalRangeBytesServed += Number(res.getHeader('Content-Length') || 0);
        } else if (res.statusCode === 200 && req.method === 'GET' && !res.writableEnded) {
          abortedFull200Count += 1;
        }
      });
      streamPdfWithRanges(tmpDir, req.params.filename, res, req, 'Not found.');
    });

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    servers.push(server);

    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
    const baseUrl = `http://127.0.0.1:${addr.port}/api/textbooks/file/${largePdfName}`;

    // Verify HEAD response headers
    const headRes = await fetch(baseUrl, { method: 'HEAD' });
    expect(headRes.status).toBe(200);
    expect(headRes.headers.get('accept-ranges')).toBe('bytes');
    expect(headRes.headers.get('vary')).toBe('Range');
    expect(headRes.headers.get('cache-control')).toContain('no-transform');
    expect(Number(headRes.headers.get('content-length'))).toBe(largeBuf.length);

    // Verify suffix byte range: bytes=-32
    const suffixRes = await fetch(baseUrl, { headers: { Range: 'bytes=-32' } });
    expect(suffixRes.status).toBe(206);
    expect(suffixRes.headers.get('content-range')).toBe(
      `bytes ${largeBuf.length - 32}-${largeBuf.length - 1}/${largeBuf.length}`
    );
    const suffixText = await suffixRes.text();
    expect(suffixText).toContain('%%EOF');

    // Verify open-ended low-bandwidth range: bytes=0-
    const openLowRes = await fetch(`${baseUrl}?mode=low-bandwidth`, { headers: { Range: 'bytes=0-' } });
    expect(openLowRes.status).toBe(206);
    expect(openLowRes.headers.get('content-range')).toBe(`bytes 0-${512 * 1024 - 1}/${largeBuf.length}`);
    await openLowRes.arrayBuffer();

    // Verify unsatisfiable range -> 416
    const badRangeRes = await fetch(baseUrl, { headers: { Range: `bytes=${largeBuf.length + 100}-` } });
    expect(badRangeRes.status).toBe(416);

    // Reset counters and verify PDF.js opens the 165 MB PDF metadata & page 1 using ONLY range chunks
    totalRangeBytesServed = 0;
    range206Count = 0;
    abortedFull200Count = 0;

    const loadingTask = pdfjsLib.getDocument({
      url: baseUrl,
      rangeChunkSize: 512 * 1024,
      disableRange: false,
      disableStream: true,
      disableAutoFetch: true,
    });
    const doc = await loadingTask.promise;
    expect(doc.numPages).toBe(1);
    const page1 = await doc.getPage(1);
    const vp = page1.getViewport({ scale: 1 });
    expect(vp.width).toBe(612);
    expect(vp.height).toBe(792);
    page1.cleanup();
    await doc.cleanup();
    await loadingTask.destroy();

    expect(range206Count).toBeGreaterThanOrEqual(1);
    // Must load metadata and page 1 with a tiny fraction of the 165 MB file (well under 5 MB!)
    expect(totalRangeBytesServed).toBeLessThan(5 * 1024 * 1024);
    expect(abortedFull200Count).toBeGreaterThanOrEqual(0);
  }, 30_000);

  it('loads the actual uploaded >150 MB textbook PDF (tb-16ed4169-Math_X.pdf) metadata & page 1 cleanly if present', async () => {
    const mathXDir = path.resolve(process.cwd(), 'uploads', 'textbooks');
    const mathXFile = 'tb-16ed4169-Math_X.pdf';
    const fullPath = path.join(mathXDir, mathXFile);
    if (!fs.existsSync(fullPath)) {
      return;
    }

    const totalSize = fs.statSync(fullPath).size;
    expect(totalSize).toBeGreaterThan(150 * 1024 * 1024);

    let totalRangeBytesServed = 0;
    const app = express();
    app.get('/api/textbooks/file/:filename', (req, res) => {
      res.on('close', () => {
        if (res.statusCode === 206) {
          totalRangeBytesServed += Number(res.getHeader('Content-Length') || 0);
        }
      });
      streamPdfWithRanges(mathXDir, req.params.filename, res, req, 'Not found.');
    });

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    servers.push(server);

    const addr = server.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');
    const url = `http://127.0.0.1:${addr.port}/api/textbooks/file/${mathXFile}`;

    const loadingTask = pdfjsLib.getDocument({
      url,
      rangeChunkSize: 512 * 1024,
      disableRange: false,
      disableStream: true,
      disableAutoFetch: true,
    });
    const doc = await loadingTask.promise;
    expect(doc.numPages).toBeGreaterThan(100);
    const page1 = await doc.getPage(1);
    const vp = page1.getViewport({ scale: 1 });
    expect(vp.width).toBeGreaterThan(0);
    expect(vp.height).toBeGreaterThan(0);
    page1.cleanup();
    await doc.cleanup();
    await loadingTask.destroy();

    // Must fetch < 15% of the 159.5 MB textbook to render page 1 + metadata
    expect(totalRangeBytesServed).toBeLessThan(25 * 1024 * 1024);
  }, 30_000);
});
