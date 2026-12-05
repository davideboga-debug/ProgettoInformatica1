// Normalizza le foto lato client prima dell'upload:
// - converte HEIC/HEIF (iPhone) in JPEG, così sono visibili in tutti i browser;
// - ridimensiona le immagini troppo grandi (foto da 48 MP) per upload rapidi;
// - applica l'orientamento EXIF disegnando l'immagine su canvas.
const MAX_BYTES = 20 * 1024 * 1024;
const JPEG_QUALITY = 0.86;

function isHeic(file: File) {
  return /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name);
}

function fileNameAsJpeg(name: string) {
  return `${name.replace(/\.[^.]+$/, "") || "foto"}.jpg`;
}

// I browser basati su Chromium e Firefox non sanno decodificare l'HEIC: in quel caso
// lo convertiamo in JPEG con un decoder WASM caricato solo quando serve.
async function decodeHeic(file: File): Promise<Blob> {
  const { default: heic2any } = await import("heic2any");
  const result = await heic2any({ blob: file, toType: "image/jpeg", quality: JPEG_QUALITY });
  return Array.isArray(result) ? result[0] : result;
}

async function loadBitmap(source: Blob): Promise<ImageBitmap> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(source, { imageOrientation: "from-image" });
  }
  const url = URL.createObjectURL(source);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return await createImageBitmap(image);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function normalizeImage(file: File, maxDimension = 1600): Promise<File> {
  if (file.size > MAX_BYTES) {
    throw new Error("La foto è troppo grande (massimo 20 MB).");
  }
  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    return file;
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await loadBitmap(file);
  } catch {
    if (!isHeic(file)) {
      throw new Error("Immagine non leggibile. Prova con una foto JPEG o PNG.");
    }
    let jpeg: Blob;
    try {
      jpeg = await decodeHeic(file);
      bitmap = await loadBitmap(jpeg);
    } catch {
      throw new Error(
        "Non riesco a convertire questa foto HEIC. Prova a caricarla da Safari su iPhone o a convertirla in JPEG.",
      );
    }
  }

  try {
    const widest = Math.max(bitmap.width, bitmap.height);
    const scale = widest > maxDimension ? maxDimension / widest : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) return file;

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
    );
    if (!blob) return file;

    return new File([blob], fileNameAsJpeg(file.name), {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}
