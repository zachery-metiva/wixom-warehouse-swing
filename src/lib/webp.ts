import sharp from "sharp";

/** Make the gallery's viewing copy: upright (EXIF), at most 2000px, WebP.
 *  Done on the server because Safari can't encode WebP in the browser. */
export async function toGalleryWebp(input: ArrayBuffer) {
  const img = sharp(Buffer.from(input), { failOn: "none" }).rotate();
  const meta = await img.metadata();
  const upright = (meta.orientation ?? 1) >= 5;
  const width = (upright ? meta.height : meta.width) ?? null;
  const height = (upright ? meta.width : meta.height) ?? null;
  const webp = await img.resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  return { webp: new Uint8Array(webp).buffer as ArrayBuffer, width, height };
}
