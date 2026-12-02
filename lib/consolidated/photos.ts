import api from "@/lib/s4bClient";

function readPresign(data: unknown): { uploadUrl: string; url: string } {
  const record = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
  const nested = record.data && typeof record.data === "object" ? (record.data as Record<string, unknown>) : {};
  return {
    uploadUrl: String(record.uploadUrl ?? nested.uploadUrl ?? "").trim(),
    url: String(record.url ?? nested.url ?? "").trim(),
  };
}

/** Presigned upload, same as the app: POST /food-listings/photos, then PUT the file to S3. */
export async function uploadListingPhoto(file: File): Promise<string> {
  const contentType = file.type === "image/jpg" || !file.type ? "image/jpeg" : file.type;
  const res = await api.post("/food-listings/photos", { contentType });
  const { uploadUrl, url } = readPresign(res.data);
  if (!uploadUrl || !url) throw new Error("Photo upload did not return a URL");
  const put = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body: file });
  if (!put.ok) {
    const error = new Error(`Photo upload failed (${put.status})`) as Error & { response?: { status: number; data: unknown } };
    error.response = { status: put.status, data: null };
    throw error;
  }
  return url;
}

export async function uploadListingPhotos(files: File[]): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files.slice(0, 5)) urls.push(await uploadListingPhoto(file));
  return urls;
}
