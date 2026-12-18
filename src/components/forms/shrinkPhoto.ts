const LONGEST_SIDE = 1600;

/** Makes a phone photo smaller (at most 1600 pixels across) and turns it into a JPEG, in the browser. */
export async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("toBlob"))), "image/jpeg", 0.85),
  );
}

/** A form's data with its photo made smaller; left as it is if the browser cannot read it. */
export async function withSmallerPhoto(form: HTMLFormElement, field = "photo"): Promise<FormData> {
  const data = new FormData(form);
  const file = data.get(field);
  if (file instanceof File && file.size > 0) {
    try {
      data.set(field, await shrink(file), "photo.jpg");
    } catch {
      // The browser could not read it; the server explains that it is not a usable photo.
    }
  }
  return data;
}
