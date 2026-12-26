// Browser-side helpers for the direct-to-Storage upload flow.

export async function readImageDimensions(
  file: File
): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

export type ParsedExif = {
  /** GPS position from the photo, when the camera recorded one. */
  lat?: number | null;
  lon?: number | null;
  takenAt: string | null;
  width: number | null;
  height: number | null;
};

export async function parseExifInBrowser(file: File): Promise<ParsedExif> {
  try {
    const [{ default: exifr }, buffer] = await Promise.all([import("exifr"), file.arrayBuffer()]);
    const exif = await exifr.parse(buffer, {
      pick: [
        "DateTimeOriginal",
        "CreateDate",
        "ImageWidth",
        "ImageHeight",
        "ExifImageWidth",
        "ExifImageHeight",
        "PixelXDimension",
        "PixelYDimension",
      ],
    });
    const captureDate = exif?.DateTimeOriginal ?? exif?.CreateDate;
    const takenAt =
      captureDate instanceof Date ? captureDate.toISOString() : null;
    const width =
      exif?.ImageWidth ?? exif?.ExifImageWidth ?? exif?.PixelXDimension ?? null;
    const height =
      exif?.ImageHeight ?? exif?.ExifImageHeight ?? exif?.PixelYDimension ?? null;
    let lat: number | null = null;
    let lon: number | null = null;
    try {
      const gps = await exifr.gps(buffer);
      if (gps && Number.isFinite(gps.latitude) && Number.isFinite(gps.longitude)) {
        lat = gps.latitude;
        lon = gps.longitude;
      }
    } catch {
      // no GPS block
    }
    return { takenAt, width, height, lat, lon };
  } catch {
    return { takenAt: null, width: null, height: null };
  }
}

export function extension(name: string, fallback = "jpg"): string {
  const m = /\.([a-z0-9]+)$/i.exec(name);
  return (m?.[1] || fallback).toLowerCase();
}

// ---- HEIC / HEIF → JPEG ---------------------------------------------
//
// iPhones save HEIC by default. Safari can display it but Chrome and
// Firefox can't, so storing it raw leaves broken images for most
// visitors. Every upload path converts HEIC to JPEG in the browser
// before uploading: Safari decodes natively (createImageBitmap); other
// browsers lazy-load the heic2any decoder (libheif/wasm, ~2.7 MB, only
// fetched when a HEIC file is actually picked). EXIF should be read
// from the ORIGINAL file (the canvas/decoder output drops it).

export function isHeicFile(file: File): boolean {
  return /image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

/** TIFF (common for astrophotography exports) — Safari shows it,
 *  Chrome / Firefox don't, so it gets the same treatment as HEIC. */
export function isTiffFile(file: File): boolean {
  return /image\/tiff?/i.test(file.type) || /\.(tiff?)$/i.test(file.name);
}

/** Image check that also accepts HEIC / TIFF files with an empty MIME
 *  type (Chrome/Windows often reports "" for .heic). */
export function isImageFile(file: File): boolean {
  return file.type.startsWith("image/") || isHeicFile(file) || isTiffFile(file);
}

async function decodeTiffToJpeg(file: File, quality: number): Promise<Blob> {
  const UTIF = (await import("utif")).default as unknown as {
    decode: (buf: ArrayBuffer) => Array<{ width: number; height: number }>;
    decodeImage: (buf: ArrayBuffer, ifd: unknown) => void;
    toRGBA8: (ifd: unknown) => Uint8Array;
  };
  const buf = await file.arrayBuffer();
  const ifds = UTIF.decode(buf);
  if (!ifds.length) throw new Error("not a readable TIFF");
  // Largest page = the main image (skip embedded thumbnails).
  const ifd = ifds.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
  UTIF.decodeImage(buf, ifd);
  const rgba = UTIF.toRGBA8(ifd);
  const canvas = document.createElement("canvas");
  canvas.width = ifd.width;
  canvas.height = ifd.height;
  const ctx = canvas.getContext("2d")!;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), ifd.width, ifd.height), 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", quality)
  );
}

async function canvasToJpeg(bitmap: ImageBitmap, quality: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", quality)
  );
}

/** Returns a web-displayable file: HEIC/HEIF/TIFF → JPEG, anything
 *  else as-is. */
export async function toWebSafeImage(file: File, quality = 0.9): Promise<File> {
  const heic = isHeicFile(file);
  const tiff = !heic && isTiffFile(file);
  if (!heic && !tiff) return file;
  let jpeg: Blob | null = null;
  try {
    // Safari (and any browser that decodes the format natively).
    const bmp = await createImageBitmap(file);
    jpeg = await canvasToJpeg(bmp, quality);
    bmp.close();
  } catch {
    if (heic) {
      const { default: heic2any } = await import("heic2any");
      const out = await heic2any({ blob: file, toType: "image/jpeg", quality });
      jpeg = Array.isArray(out) ? out[0] : out;
    } else {
      jpeg = await decodeTiffToJpeg(file, quality);
    }
  }
  const name = file.name.replace(/\.(heic|heif|tiff?)$/i, "") + ".jpg";
  return new File([jpeg], name, { type: "image/jpeg", lastModified: file.lastModified });
}

// ---- EXIF place auto-tagging ------------------------------------------
//
// Photos with GPS get their place as tags (e.g. "kyoto", "japan").
// Reverse geocoding uses OpenStreetMap Nominatim (keyless; called from
// the admin's browser at upload time only). Coordinates are rounded to
// 2 decimals (~1 km) before leaving the browser, and results are cached
// per rounded spot so a batch from one place makes a single request.

const placeCache = new Map<string, Promise<string[]>>();

export function placeKey(lat: number, lon: number): string {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`;
}

export function placeTagsFor(lat: number, lon: number): Promise<string[]> {
  const key = placeKey(lat, lon);
  const hit = placeCache.get(key);
  if (hit) return hit;
  const [rlat, rlon] = key.split(",");
  const p = fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=${rlat}&lon=${rlon}`,
    { signal: AbortSignal.timeout(8000), headers: { Accept: "application/json" } }
  )
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      const a = d?.address ?? {};
      const place: string | undefined = a.city ?? a.town ?? a.village ?? a.municipality ?? a.county ?? a.state;
      const country: string | undefined = a.country;
      return Array.from(
        new Set([place, country].filter((x): x is string => !!x).map((x) => x.trim().toLowerCase()))
      ).slice(0, 2);
    })
    .catch(() => [] as string[]);
  placeCache.set(key, p);
  return p;
}

// ---- pictures inside a page (blog posts, the bio) ---------------------

/** At most `maxSide` pixels, and without the notes a camera leaves in the
 *  file (which can say where it was taken). Only photos are redrawn;
 *  drawings and animations (PNG, GIF, WebP) stay as they are. */
export async function toPagePicture(
  file: File,
  maxSide: number
): Promise<{ file: File; width: number; height: number }> {
  const web = await toWebSafeImage(file);
  const bitmap = await createImageBitmap(web);
  try {
    if (web.type !== "image/jpeg") return { file: web, width: bitmap.width, height: bitmap.height };
    return await asJpeg(bitmap, maxSide);
  } finally {
    bitmap.close();
  }
}

async function asJpeg(bitmap: ImageBitmap, maxSide: number): Promise<{ file: File; width: number; height: number }> {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.88)
  );
  return { file: new File([blob], "picture.jpg", { type: "image/jpeg" }), width: canvas.width, height: canvas.height };
}

/** The still from a video, for a post: always a JPEG, like its name says. */
export async function toStill(picture: Blob, maxSide = 1600): Promise<File> {
  const bitmap = await createImageBitmap(picture);
  try {
    return (await asJpeg(bitmap, maxSide)).file;
  } finally {
    bitmap.close();
  }
}
