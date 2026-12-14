export const AVATAR_SIZE = 256;
const AVATAR_QUALITY = 0.85;

export class AvatarPhotoError extends Error {
  constructor() {
    super("This photo can't be opened here. Choose a JPG, PNG or WebP image.");
    this.name = "AvatarPhotoError";
  }
}

export function squareCrop(width: number, height: number) {
  const side = Math.min(width, height);
  return { x: Math.floor((width - side) / 2), y: Math.floor((height - side) / 2), side };
}

export async function toAvatarFile(photo: Blob): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(photo, { imageOrientation: "from-image" });
  } catch {
    throw new AvatarPhotoError();
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new AvatarPhotoError();
    context.fillStyle = "white";
    context.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    context.imageSmoothingQuality = "high";
    const { x, y, side } = squareCrop(bitmap.width, bitmap.height);
    context.drawImage(bitmap, x, y, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", AVATAR_QUALITY));
    if (!blob) throw new AvatarPhotoError();
    return new File([blob], "profile-picture.jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}
