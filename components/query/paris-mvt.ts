/**
 * Zero-dependency Mapbox Vector Tile (MVT v2 / OpenMapTiles .pbf) decoder tailored for
 * OpenFreeMap's keyless Cloudflare-CDN Paris tiles centered on 48°51'24"N, 2°21'05"E.
 *
 * Extracts pure, 100% label-free vector geometry:
 * - `transportation` (real Parisian streets, alleys, avenues, bridges, Haussmann boulevards)
 * - `water` (real Seine riverbanks wrapping Île de la Cité & Île Saint-Louis)
 * - `building` (real Parisian courtyard & landmark building footprints)
 */

export type RoadTier = "major" | "avenue" | "street" | "alley";

export interface ParisRoad {
  tier: RoadTier;
  pts: Array<[number, number]>;
}

export interface ParisVectorTileData {
  roads: ParisRoad[];
  water: Array<Array<[number, number]>>;
  buildings: Array<Array<[number, number]>>;
}

// 48°51'24"N, 2°21'05"E (48.856667, 2.351389) at zoom 14:
//   x = 8299.09, y = 5636.46
// Fetching tiles (8298, 5636) and (8299, 5636) covers ~3.2km x 1.6km from the Louvre
// across Île de la Cité, Hôtel de Ville, Châtelet, and Le Marais to Bastille.
const PARIS_Z = 14;
const PARIS_TILES = [
  { col: 0, x: 8298, y: 5636 },
  { col: 1, x: 8299, y: 5636 },
] as const;

const CENTER_TX = 1.09; // 8299.09 - 8298
const CENTER_TY = 0.455; // slightly north of Seine so Marais + Rivoli + Île de la Cité fill the heart
const TILE_PX = 520; // ~1609m per tile -> ~0.323 px/m (~16-22px per Parisian city block)
const ROT_RAD = (-7 * Math.PI) / 180;
const COS_R = Math.cos(ROT_RAD);
const SIN_R = Math.sin(ROT_RAD);

const PLANET_TILEJSON_URL = "https://tiles.openfreemap.org/planet";
const FALLBACK_TILE_TEMPLATE = "https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf";

const utf8 = new TextDecoder("utf-8");

class PbfReader {
  buf: Uint8Array;
  pos: number;
  end: number;

  constructor(buf: Uint8Array, start = 0, end = buf.length) {
    this.buf = buf;
    this.pos = start;
    this.end = end;
  }

  readVarint(): number {
    let val = 0;
    let mult = 1;
    while (this.pos < this.end) {
      const b = this.buf[this.pos++]!;
      val += (b & 0x7f) * mult;
      if ((b & 0x80) === 0) return val;
      mult *= 128;
    }
    return val;
  }

  readVarint32(): number {
    let val = 0;
    let shift = 0;
    while (this.pos < this.end) {
      const b = this.buf[this.pos++]!;
      val |= (b & 0x7f) << shift;
      if ((b & 0x80) === 0) return val >>> 0;
      shift += 7;
    }
    return val >>> 0;
  }

  skip(wireType: number) {
    if (wireType === 0) {
      while (this.pos < this.end && (this.buf[this.pos++]! & 0x80) !== 0) {
        // advance past varint
      }
    } else if (wireType === 1) {
      this.pos += 8;
    } else if (wireType === 2) {
      const len = this.readVarint();
      this.pos += len;
    } else if (wireType === 5) {
      this.pos += 4;
    } else {
      this.pos = this.end;
    }
  }

  readString(len: number): string {
    const slice = this.buf.subarray(this.pos, this.pos + len);
    this.pos += len;
    return utf8.decode(slice);
  }
}

function unzigzag(n: number): number {
  return (n >>> 1) ^ -(n & 1);
}

function projectTilePt(col: number, gx: number, gy: number, extent: number): [number, number] {
  const dx = (col + gx / extent - CENTER_TX) * TILE_PX;
  const dy = (gy / extent - CENTER_TY) * TILE_PX;
  const x = 292 + dx * COS_R - dy * SIN_R;
  const y = 224 + dx * SIN_R + dy * COS_R;
  return [x, y];
}

function classifyRoadClass(cls: string | undefined): RoadTier | null {
  if (!cls) return "street";
  if (cls === "motorway" || cls === "trunk" || cls === "primary" || cls === "secondary") {
    return "major";
  }
  if (cls === "tertiary") return "avenue";
  if (cls === "minor") return "street";
  if (cls === "service" || cls === "path" || cls === "track") return "alley";
  // Skip rail/ferry/aerialway lines so street architecture stays clean
  return null;
}

function decodeGeometry(
  buf: Uint8Array,
  start: number,
  end: number,
  col: number,
  extent: number,
): Array<Array<[number, number]>> {
  const r = new PbfReader(buf, start, end);
  const lines: Array<Array<[number, number]>> = [];
  let current: Array<[number, number]> | null = null;
  let cx = 0;
  let cy = 0;

  while (r.pos < r.end) {
    const cmdInt = r.readVarint32();
    const cmd = cmdInt & 0x7;
    const count = cmdInt >>> 3;

    if (cmd === 1) {
      // MoveTo
      for (let i = 0; i < count; i++) {
        cx += unzigzag(r.readVarint32());
        cy += unzigzag(r.readVarint32());
        if (current && current.length >= 2) lines.push(current);
        current = [projectTilePt(col, cx, cy, extent)];
      }
    } else if (cmd === 2) {
      // LineTo
      if (!current) current = [];
      for (let i = 0; i < count; i++) {
        cx += unzigzag(r.readVarint32());
        cy += unzigzag(r.readVarint32());
        current.push(projectTilePt(col, cx, cy, extent));
      }
    } else if (cmd === 7) {
      // ClosePath
      if (current && current.length >= 2) {
        lines.push(current);
        current = null;
      }
    } else {
      break;
    }
  }
  if (current && current.length >= 2) lines.push(current);
  return lines;
}

function isInCanvasBounds(pts: Array<[number, number]>): boolean {
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i]!;
    if (x >= -24 && x <= 584 && y >= -24 && y <= 484) return true;
  }
  return false;
}

function parseValueString(buf: Uint8Array, start: number, end: number): string {
  const r = new PbfReader(buf, start, end);
  while (r.pos < r.end) {
    const tag = r.readVarint32();
    const field = tag >>> 3;
    const wire = tag & 0x7;
    if (field === 1 && wire === 2) {
      const len = r.readVarint();
      return r.readString(len);
    }
    r.skip(wire);
  }
  return "";
}

function decodeLayer(
  buf: Uint8Array,
  start: number,
  end: number,
  col: number,
  out: ParisVectorTileData,
) {
  const r = new PbfReader(buf, start, end);
  let name = "";
  let extent = 4096;
  const keys: string[] = [];
  const values: string[] = [];
  const features: Array<[number, number]> = [];

  while (r.pos < r.end) {
    const tag = r.readVarint32();
    const field = tag >>> 3;
    const wire = tag & 0x7;

    if (field === 1 && wire === 2) {
      name = r.readString(r.readVarint());
    } else if (field === 2 && wire === 2) {
      const len = r.readVarint();
      features.push([r.pos, r.pos + len]);
      r.pos += len;
    } else if (field === 3 && wire === 2) {
      keys.push(r.readString(r.readVarint()));
    } else if (field === 4 && wire === 2) {
      const len = r.readVarint();
      values.push(parseValueString(buf, r.pos, r.pos + len));
      r.pos += len;
    } else if (field === 5 && wire === 0) {
      extent = r.readVarint();
    } else {
      r.skip(wire);
    }
  }

  if (name !== "transportation" && name !== "water" && name !== "building") return;

  const classKeyIdx = keys.indexOf("class");

  for (const [fStart, fEnd] of features) {
    const fr = new PbfReader(buf, fStart, fEnd);
    let geomType = 0;
    let geomStart = 0;
    let geomEnd = 0;
    let classVal: string | undefined;

    while (fr.pos < fr.end) {
      const tag = fr.readVarint32();
      const field = tag >>> 3;
      const wire = tag & 0x7;

      if (field === 2 && wire === 2) {
        const len = fr.readVarint();
        const tEnd = fr.pos + len;
        if (classKeyIdx >= 0) {
          while (fr.pos < tEnd) {
            const k = fr.readVarint32();
            const v = fr.readVarint32();
            if (k === classKeyIdx) classVal = values[v];
          }
        } else {
          fr.pos = tEnd;
        }
      } else if (field === 3 && wire === 0) {
        geomType = fr.readVarint32();
      } else if (field === 4 && wire === 2) {
        const len = fr.readVarint();
        geomStart = fr.pos;
        geomEnd = fr.pos + len;
        fr.pos = geomEnd;
      } else {
        fr.skip(wire);
      }
    }

    if (geomEnd <= geomStart) continue;

    if (name === "transportation" && geomType === 2) {
      const tier = classifyRoadClass(classVal);
      if (!tier) continue;
      const lines = decodeGeometry(buf, geomStart, geomEnd, col, extent);
      for (const pts of lines) {
        if (pts.length >= 2 && isInCanvasBounds(pts)) {
          out.roads.push({ tier, pts });
        }
      }
    } else if (name === "water" && geomType === 3) {
      const rings = decodeGeometry(buf, geomStart, geomEnd, col, extent);
      for (const pts of rings) {
        if (pts.length >= 3 && isInCanvasBounds(pts)) {
          out.water.push(pts);
        }
      }
    } else if (name === "building" && geomType === 3) {
      const rings = decodeGeometry(buf, geomStart, geomEnd, col, extent);
      for (const pts of rings) {
        if (pts.length >= 3 && isInCanvasBounds(pts)) {
          out.buildings.push(pts);
        }
      }
    }
  }
}

async function maybeGunzip(raw: ArrayBuffer): Promise<Uint8Array> {
  const bytes = new Uint8Array(raw);
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b && typeof DecompressionStream !== "undefined") {
    const ds = new DecompressionStream("gzip");
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    const out = await new Response(stream).arrayBuffer();
    return new Uint8Array(out);
  }
  return bytes;
}

function decodeTilePbf(bytes: Uint8Array, col: number, out: ParisVectorTileData) {
  const r = new PbfReader(bytes);
  while (r.pos < r.end) {
    const tag = r.readVarint32();
    const field = tag >>> 3;
    const wire = tag & 0x7;
    if (field === 3 && wire === 2) {
      const len = r.readVarint();
      decodeLayer(bytes, r.pos, r.pos + len, col, out);
      r.pos += len;
    } else {
      r.skip(wire);
    }
  }
}

async function resolveTileTemplate(): Promise<string> {
  try {
    const res = await fetch(PLANET_TILEJSON_URL);
    if (!res.ok) return FALLBACK_TILE_TEMPLATE;
    const json = (await res.json()) as { tiles?: string[] };
    const first = json.tiles?.[0];
    if (typeof first === "string" && first.includes("{z}")) return first;
  } catch {
    // Fall back to direct template
  }
  return FALLBACK_TILE_TEMPLATE;
}

let cachedParisPromise: Promise<ParisVectorTileData> | null = null;

export function fetchOpenFreeMapParis(): Promise<ParisVectorTileData> {
  if (cachedParisPromise) return cachedParisPromise;
  cachedParisPromise = (async () => {
    const template = await resolveTileTemplate();
    const out: ParisVectorTileData = { roads: [], water: [], buildings: [] };

    const buffers = await Promise.all(
      PARIS_TILES.map(async (tile) => {
        const url = template
          .replace("{z}", String(PARIS_Z))
          .replace("{x}", String(tile.x))
          .replace("{y}", String(tile.y));
        const res = await fetch(url);
        if (!res.ok) throw new Error(`OpenFreeMap tile ${res.status}: ${url}`);
        const bytes = await maybeGunzip(await res.arrayBuffer());
        return { col: tile.col, bytes };
      }),
    );

    for (const { col, bytes } of buffers) {
      decodeTilePbf(bytes, col, out);
    }
    return out;
  })().catch((err) => {
    cachedParisPromise = null;
    throw err;
  });
  return cachedParisPromise;
}
