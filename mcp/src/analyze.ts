import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { analysisSize, type ScopeImage } from '../../src/lib/scopes/image';
import { computeReadings, type ScopeReadings } from '../../src/lib/scopes/readings';

// NOTE: a guard. The decode cache is keyed by filename and served old readings for a rewritten screenshot.
// Reading files into memory already avoids that.
sharp.cache(false);

// NOTE: SVG is off. librsvg is not a browser, and an SVG can pull in other files.
sharp.block({ operation: ['VipsForeignLoadSvg'] });

export interface LoadedImage {
  image: ScopeImage;
  /** Displayed size before downsampling. */
  source: [number, number];
}

/** Decodes an image file into the panel's analysis shape. Rejects with a message fit to show an agent. */
export async function loadImage(path: string): Promise<LoadedImage> {
  const file = resolve(path);
  const bytes = await readRegularFile(file);
  try {
    return await decode(bytes);
  } catch (error) {
    throw new Error(`Not a readable image: ${file} (${oneLine(error)})`, { cause: error });
  }
}

// Read here, not by sharp: libvips parses a trailing [..] in a path as options, and blocks forever on a pipe.
async function readRegularFile(file: string): Promise<Buffer> {
  const failed = (error: unknown): never => {
    throw new Error(diskReason(error, file));
  };
  const entry = await stat(file).catch(failed);
  if (!entry.isFile()) throw new Error(`Not a file: ${file}`);
  return readFile(file).catch(failed);
}

function diskReason(error: unknown, file: string): string {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === 'ENOENT' || code === 'ENOTDIR' || code === 'ENAMETOOLONG') return `No file at ${file}`;
  if (code === 'EACCES' || code === 'EPERM') return `No permission to read ${file}`;
  return `Cannot read ${file} (${code ?? oneLine(error)})`;
}

// libvips logs a line per failed step. The first names the failure and the last is nearest the cause.
function oneLine(error: unknown): string {
  const lines = (error instanceof Error ? error.message : String(error))
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length <= 1) return lines[0] ?? 'unknown error';
  return `${lines[0]} ... ${lines[lines.length - 1]}`;
}

async function decode(bytes: Buffer): Promise<LoadedImage> {
  // NOTE: autoOrient sizes have EXIF rotation applied, so waveform bands run left to right as displayed.
  const { width: sourceWidth, height: sourceHeight } = (await sharp(bytes).metadata()).autoOrient;
  const [width, height] = analysisSize(sourceWidth, sourceHeight);

  // Transparent areas read as white, a browser's default page background.
  let pipeline = sharp(bytes).autoOrient().flatten({ background: '#ffffff' });
  // NOTE: linear kernel. Sharper ones ring past the source's range and report clipping that is not there.
  if (width < sourceWidth) pipeline = pipeline.resize(width, height, { fit: 'fill', kernel: 'linear' });
  const { data, info } = await pipeline
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return {
    image: {
      data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
      width: info.width,
      height: info.height,
    },
    source: [sourceWidth, sourceHeight],
  };
}

/** Readings for an image file. Page fields and age are null: a file has no page and no capture time. */
export async function analyzeImage(path: string): Promise<ScopeReadings> {
  const { image, source } = await loadImage(path);
  return computeReadings(image, { url: null, title: null, source, scroll: null, ageMs: null });
}
