import type postgres from 'postgres';
import { postgresExportSource } from '../../lib/export/postgres-v2';
import { writeLocalMemoryExport } from '../../lib/export/local-file';
export const exportMemory = (connection: ReturnType<typeof postgres>, path: string) =>
  writeLocalMemoryExport(postgresExportSource(connection), path);
