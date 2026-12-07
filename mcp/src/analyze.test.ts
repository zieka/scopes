import { execFileSync } from 'node:child_process';
import { closeSync, constants, openSync } from 'node:fs';
import { chmod, copyFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { expect, onTestFinished, test } from 'vitest';
import { loadImage } from './analyze';
import { at, flatImage, paintedPng } from './fixtures';

const firstPixel = (data: Uint8ClampedArray) => [...data.subarray(0, 4)];
// Permission bits mean nothing on Windows or to root.
const permissionsApply = process.platform !== 'win32' && process.getuid?.() !== 0;

test('small image loads at its own size as RGBA', async () => {
  await flatImage(64, 32, [37, 99, 235]).png().toFile(at('small.png'));
  const { image, source } = await loadImage(at('small.png'));
  expect(source).toEqual([64, 32]);
  expect([image.width, image.height]).toEqual([64, 32]);
  expect(image.data).toBeInstanceOf(Uint8ClampedArray);
  expect(image.data).toHaveLength(64 * 32 * 4);
  expect(firstPixel(image.data)).toEqual([37, 99, 235, 255]);
});

test('wide image is downsampled to 480 wide, height rounded as the panel does', async () => {
  await flatImage(1000, 333, [9, 9, 9]).png().toFile(at('wide.png'));
  const { image, source } = await loadImage(at('wide.png'));
  expect(source).toEqual([1000, 333]);
  expect([image.width, image.height]).toEqual([480, 160]);
});

test('transparent pixels read as white, not as the color hidden under them', async () => {
  await flatImage(8, 8, [255, 0, 0], 0).png().toFile(at('clear.png'));
  expect(firstPixel((await loadImage(at('clear.png'))).image.data)).toEqual([255, 255, 255, 255]);
});

test('wide-gamut file is converted to sRGB', async () => {
  // A Display P3 file stores sRGB red as about (234, 51, 34).
  await flatImage(8, 8, [255, 0, 0]).withIccProfile('p3').png().toFile(at('p3.png'));
  expect((await sharp(at('p3.png')).metadata()).hasProfile).toBe(true);
  const [r, g, b] = firstPixel((await loadImage(at('p3.png'))).image.data);
  expect(r).toBeGreaterThanOrEqual(253);
  expect(g).toBeLessThanOrEqual(2);
  expect(b).toBeLessThanOrEqual(2);
});

test('downsampling adds no level outside the source range', async () => {
  await paintedPng(at('stripes.png'), 1920, 40, (x) => {
    const v = Math.floor(x / 7) % 2 ? 200 : 60;
    return [v, v, v];
  });
  const { image } = await loadImage(at('stripes.png'));
  let min = 255;
  let max = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    min = Math.min(min, image.data[i]);
    max = Math.max(max, image.data[i]);
  }
  expect(image.width).toBe(480);
  expect(min).toBeGreaterThanOrEqual(60);
  expect(max).toBeLessThanOrEqual(200);
});

test('EXIF-rotated photo loads upright', async () => {
  await flatImage(40, 20, [10, 20, 30]).withMetadata({ orientation: 6 }).jpeg().toFile(at('rotated.jpg'));
  const { image, source } = await loadImage(at('rotated.jpg'));
  expect(source).toEqual([20, 40]);
  expect([image.width, image.height]).toEqual([20, 40]);
});

test('grayscale and 16-bit files load as 8-bit RGBA', async () => {
  await flatImage(8, 8, [128, 128, 128]).toColourspace('b-w').png().toFile(at('gray.png'));
  await flatImage(8, 8, [255, 255, 255]).toColourspace('rgb16').png().toFile(at('deep.png'));
  expect((await sharp(at('gray.png')).metadata()).channels).toBe(1);
  expect((await sharp(at('deep.png')).metadata()).depth).toBe('ushort');
  expect(firstPixel((await loadImage(at('gray.png'))).image.data)).toEqual([128, 128, 128, 255]);
  const deep = (await loadImage(at('deep.png'))).image;
  expect(deep.data).toHaveLength(8 * 8 * 4);
  expect(firstPixel(deep.data)).toEqual([255, 255, 255, 255]);
});

test('relative path resolves against the working directory', async () => {
  await expect(loadImage('nope.png')).rejects.toThrow(`No file at ${resolve('nope.png')}`);
});

test('a file overwritten at the same path is read fresh', async () => {
  await flatImage(800, 600, [0, 0, 0]).webp({ lossless: true }).toFile(at('shot.webp'));
  expect((await loadImage(at('shot.webp'))).source).toEqual([800, 600]);
  await flatImage(1600, 400, [255, 255, 255]).webp({ lossless: true }).toFile(at('shot.webp'));
  const { image, source } = await loadImage(at('shot.webp'));
  expect(source).toEqual([1600, 400]);
  expect(firstPixel(image.data)).toEqual([255, 255, 255, 255]);
});

test.skipIf(process.platform === 'win32')(
  'a named pipe is refused, not read',
  async () => {
    execFileSync('mkfifo', [at('pipe.png')]);
    // If the pipe is ever opened for reading again, a writer frees the blocked reader so the run can end.
    onTestFinished(() => {
      try {
        closeSync(openSync(at('pipe.png'), constants.O_WRONLY | constants.O_NONBLOCK));
      } catch {
        // no reader, nothing to free
      }
    });
    await expect(loadImage(at('pipe.png'))).rejects.toThrow(`Not a file: ${at('pipe.png')}`);
  },
  2000,
);

test.skipIf(!permissionsApply)('an unreadable file: the error says permission, not format', async () => {
  await flatImage(8, 8, [1, 2, 3]).png().toFile(at('locked.png'));
  await chmod(at('locked.png'), 0o000);
  await expect(loadImage(at('locked.png'))).rejects.toThrow(`No permission to read ${at('locked.png')}`);
});

test.skipIf(!permissionsApply)('a file in an unsearchable folder: the error says permission, not missing', async () => {
  await mkdir(at('vault'));
  await flatImage(8, 8, [1, 2, 3]).png().toFile(at('vault/in.png'));
  await chmod(at('vault'), 0o000);
  onTestFinished(() => chmod(at('vault'), 0o700));
  await expect(loadImage(at('vault/in.png'))).rejects.toThrow(`No permission to read ${at('vault/in.png')}`);
});

test('a filename ending in a bracket loads', async () => {
  await flatImage(8, 8, [1, 2, 3]).png().toFile(at('plain.png'));
  await copyFile(at('plain.png'), at('shot[1]'));
  expect(firstPixel((await loadImage(at('shot[1]'))).image.data)).toEqual([1, 2, 3, 255]);
});

test('SVG is refused', async () => {
  await writeFile(
    at('icon.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="#00f"/></svg>',
  );
  await expect(loadImage(at('icon.svg'))).rejects.toThrow(/^Not a readable image: .*icon\.svg \(/);
});

test('a decoder error is cut to one line', async () => {
  // An HEIC header over junk makes the decoder log a line per failed seek.
  const header = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic\0\0\0\0mif1heic')]);
  await writeFile(at('fake.heic'), Buffer.concat([header, Buffer.alloc(64, 7)]));
  const message = await loadImage(at('fake.heic')).then(
    () => '',
    (error: Error) => error.message,
  );
  expect(message).toMatch(/^Not a readable image: .*fake\.heic \(/);
  expect(message).not.toContain('\n');
  expect(message.length).toBeLessThan(400);
});
