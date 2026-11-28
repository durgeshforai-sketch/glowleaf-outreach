import { AppError, createCampaignFromUpload } from "./engine";
import { json } from "./http";

const MAX_BYTES = 5 * 1024 * 1024;

/** Accepts multipart/form-data (any file field; "file" preferred) or a raw .xlsx body. */
export async function handleUpload(req: Request) {
  const ct = req.headers.get("content-type") || "";
  let buf: ArrayBuffer | null = null;
  let name = "upload.xlsx";
  if (ct.includes("multipart/form-data")) {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new AppError(400, "Could not read the uploaded form. Send the roster as multipart/form-data with a field named \"file\".");
    }
    const file = (form.get("file") as File | null) || ([...form.values()].find((v) => typeof v !== "string") as File | undefined) || null;
    if (!file || typeof file === "string") throw new AppError(400, "No file was uploaded. Attach the roster .xlsx in a field named \"file\".");
    name = file.name || name;
    if (file.size > MAX_BYTES) throw new AppError(413, "The file is larger than 5 MB. A roster should be much smaller; please check the file.");
    buf = await file.arrayBuffer();
  } else {
    buf = await req.arrayBuffer();
    if (!buf.byteLength) throw new AppError(400, "No file was uploaded. Attach the roster .xlsx in a field named \"file\".");
    name = req.headers.get("x-file-name") || new URL(req.url).searchParams.get("filename") || name;
    if (buf.byteLength > MAX_BYTES) throw new AppError(413, "The file is larger than 5 MB.");
  }
  if (!buf) throw new AppError(400, "No file was uploaded. Attach the roster .xlsx in a field named \"file\".");
  const result = await createCampaignFromUpload(buf, name);
  return json(result, result.ok ? 201 : 422);
}
