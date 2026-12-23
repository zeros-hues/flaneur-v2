import {
  customType,
  index,
  timestamp,
  vector,
  type ExtraConfigColumn,
} from "drizzle-orm/pg-core";

/** Dimension of every embedding column. */
export const EMBEDDING_DIMENSIONS = 768;

export const embedding = (name: string) => vector(name, { dimensions: EMBEDDING_DIMENSIONS });

/** timestamptz */
export const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** Drizzle has no built-in bytea column. */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/** HNSW index using cosine distance, shared by all vector columns (upgraded in 0020). */
export const hnswCosine = (name: string, column: ExtraConfigColumn) =>
  index(name).using("hnsw", column.op("vector_cosine_ops")).with({ m: 16, ef_construction: 64 });

/** Legacy alias preserved for backward-compatible imports. */
export const ivfflatCosine = hnswCosine;
