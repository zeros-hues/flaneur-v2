import { randomUUID } from 'node:crypto';
import { open, link, unlink, realpath } from 'node:fs/promises';
import { dirname, join, basename } from 'node:path';
import { buildMemoryExport, type ExportSource } from './v2';

/** Complete checked snapshot first, then publish a private file without overwriting an existing export. */
export async function writeLocalMemoryExport(source: ExportSource, destination: string, maxBytes = 64 * 1024 * 1024) {
  const parent = await realpath(dirname(destination));
  const target = join(parent, basename(destination)), temporary = join(parent, `.flaneur-${randomUUID()}.partial`);
  const document = await buildMemoryExport(source, { maxBytes });
  const body = JSON.stringify(document), bytes = Buffer.byteLength(body);
  let created = false;
  try {
    const file = await open(temporary, 'wx', 0o600); created = true;
    try { await file.writeFile(body, 'utf8'); await file.sync(); } finally { await file.close(); }
    // Atomic publication/no-replace: rename can overwrite. Hard-link failure is explicit failure.
    await link(temporary, target);
    return { version: document.version, bytes, path: target };
  } finally { if (created) await unlink(temporary).catch(() => {}); }
}
