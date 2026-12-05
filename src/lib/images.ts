// Normalizza le foto lato client prima dell'upload:
// - converte HEIC/HEIF (iPhone) e altri formati in JPEG, così sono visibili in tutti i browser;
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

export async function normalizeImage(file: File, maxDimension = 1600): Promise<File> {
  if (file.size > MAX_BYTES) {
    throw new Error("La foto è troppo grande (massimo 20 MB).");
  }
  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    return file;
  }

  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;

  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(url);
    if (isHeic(file)) {
      throw new Error(
        "Le foto HEIC non sono supportate da questo browser. Caricale da Safari su iPhone o convertile in JPEG.",
      );
    }
    throw new Error("Immagine non leggibile. Prova con una foto JPEG o PNG.");
  }

  try {
    const widest = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = widest > maxDimension ? maxDimension / widest : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

    const context = canvas.getContext("2d");
    if (!context) return file;

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
    );
    if (!blob) return file;

    return new File([blob], fileNameAsJpeg(file.name), {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
