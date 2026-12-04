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

/** Full-resolution download copy with the photo's hidden metadata removed
 *  (GPS location, camera serials, timestamps). Upright, same size, colour
 *  profile kept. PNG and WebP stay in their format; everything else is JPEG. */
export async function cleanOriginal(input: ArrayBuffer) {
  const img = sharp(Buffer.from(input), { failOn: "none" }).rotate().keepIccProfile();
  const { format } = await img.metadata();
  const out =
    format === "png"
      ? { buf: await img.png().toBuffer(), ext: "png", type: "image/png" }
      : format === "webp"
        ? { buf: await img.webp({ quality: 95 }).toBuffer(), ext: "webp", type: "image/webp" }
        : { buf: await img.jpeg({ quality: 92, mozjpeg: true }).toBuffer(), ext: "jpg", type: "image/jpeg" };
  return { bytes: new Uint8Array(out.buf).buffer as ArrayBuffer, ext: out.ext, contentType: out.type };
}

/** True when two images show the same picture: both are shrunk to a 64x64
 *  grey thumbnail and compared. Catches a visitor sending a harmless preview
 *  with a different "original". */
export async function sameImage(a: ArrayBuffer, b: ArrayBuffer) {
  const tiny = (x: ArrayBuffer) =>
    sharp(Buffer.from(x), { failOn: "none" }).rotate().resize(64, 64, { fit: "fill" }).greyscale().raw().toBuffer();
  const [p, q] = await Promise.all([tiny(a), tiny(b)]);
  if (p.length !== q.length) return false;
  let diff = 0;
  for (let i = 0; i < p.length; i++) diff += Math.abs(p[i] - q[i]);
  return diff / p.length < 16;
}
