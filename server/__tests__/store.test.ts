import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('atomic serialized store writes', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.resetModules();
    vi.doUnmock('../config/env');
    while (tempDirs.length) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('serializes concurrent mutateStore calls without losing updates and leaves zero tmp files', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-store-test-'));
    tempDirs.push(tmpDir);

    vi.resetModules();
    vi.doMock('../config/env', async () => {
      const actual = await vi.importActual<typeof import('../config/env')>('../config/env');
      return {
        ...actual,
        DATA_DIR: tmpDir,
        STORE_PATH: path.join(tmpDir, 'store.json'),
        PDF_JOBS_PATH: path.join(tmpDir, 'pdf-jobs.json'),
      };
    });

    const storeMod = await import('../services/store');
    storeMod.resetStoreCacheForTests();
    storeMod.initStore();

    // Launch 15 concurrent mutations simultaneously
    await Promise.all(
      Array.from({ length: 15 }, (_, idx) =>
        storeMod.mutateStore((s) => {
          s.contactMessages.push({
            id: `msg-${idx}`,
            name: `Student ${idx}`,
            email: `s${idx}@edubridge.pk`,
            message: 'Concurrent write test',
            createdAt: new Date().toISOString(),
          });
        })
      )
    );

    const diskParsed = JSON.parse(fs.readFileSync(path.join(tmpDir, 'store.json'), 'utf8')) as {
      contactMessages: Array<{ id: string }>;
    };
    expect(diskParsed.contactMessages).toHaveLength(15);

    const remainingFiles = fs.readdirSync(tmpDir);
    expect(remainingFiles.filter((f) => f.endsWith('.tmp'))).toHaveLength(0);
  });
});
