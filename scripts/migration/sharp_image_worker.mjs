import sharp from 'sharp';

const PROCESS_ARGUMENT_OFFSET = 2;
const [maxWidthValue, maxHeightValue, maxPixelsValue] = process.argv.slice(
  PROCESS_ARGUMENT_OFFSET,
);
const maxWidth = Number(maxWidthValue);
const maxHeight = Number(maxHeightValue);
const maxPixels = Number(maxPixelsValue);

try {
  if (
    !Number.isSafeInteger(maxWidth) ||
    !Number.isSafeInteger(maxHeight) ||
    !Number.isSafeInteger(maxPixels)
  ) {
    throw new Error('invalid worker arguments');
  }

  const imageBytes = Buffer.concat(await Array.fromAsync(process.stdin));
  const image = sharp(imageBytes, {
    animated: true,
    failOn: 'warning',
    limitInputPixels: maxPixels,
  });
  const { width, height, pages = 1, pageHeight } = await image.metadata();
  const frameHeight = pages > 1 ? pageHeight : height;
  const framePixels = width * frameHeight;
  const totalPixels = framePixels * pages;
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(frameHeight) ||
    !Number.isSafeInteger(pages) ||
    width < 1 ||
    frameHeight < 1 ||
    pages < 1 ||
    width > maxWidth ||
    frameHeight > maxHeight ||
    !Number.isSafeInteger(totalPixels) ||
    totalPixels > maxPixels
  ) {
    throw new Error('image dimensions or aggregate frame pixels exceed limits');
  }

  // Animated mode plus stats forces a full decode of every frame.
  await image.stats();
  process.stdout.write(
    JSON.stringify({
      width,
      height: frameHeight,
      pages,
      pixels: totalPixels,
    }),
  );
} catch {
  process.stderr.write('Image worker failed validation.\n');
  throw new Error('Image worker failed validation.');
}
