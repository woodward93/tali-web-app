import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey, X-File-Ext",
};

const BUCKET_NAME = "logos";

const ALLOWED_EXT = new Set(["jpg", "jpeg", "png", "gif", "webp"]);
const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeExt(raw: string | null | undefined): string {
  const cleaned = (raw ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (ALLOWED_EXT.has(cleaned)) return cleaned === "jpeg" ? "jpg" : cleaned;
  return "png";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json(401, { error: "Missing authorization" });

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) return json(401, { error: "Unauthorized" });

    const url = new URL(req.url);
    const contentTypeHeader = (req.headers.get("Content-Type") ?? "").toLowerCase();

    let bytes: ArrayBuffer;
    let ext: string;
    let contentType: string;

    if (contentTypeHeader.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!file || typeof file === "string") {
        return json(400, { error: "No file uploaded" });
      }
      const fileObj = file as File;
      const nameExt = fileObj.name?.split(".").pop() ?? "";
      const typeExt = (fileObj.type ?? "").split("/").pop() ?? "";
      ext = normalizeExt(nameExt || typeExt);
      contentType = CONTENT_TYPE_BY_EXT[ext] ?? fileObj.type ?? "image/png";
      bytes = await fileObj.arrayBuffer();
    } else {
      ext = normalizeExt(
        req.headers.get("X-File-Ext") ?? url.searchParams.get("ext"),
      );
      contentType = CONTENT_TYPE_BY_EXT[ext] ?? (contentTypeHeader || "image/png");
      bytes = await req.arrayBuffer();
    }

    if (!bytes || bytes.byteLength === 0) {
      return json(400, { error: "Empty file" });
    }
    if (bytes.byteLength > 3 * 1024 * 1024) {
      return json(413, { error: "Image is too large (max 3MB)" });
    }

    const fileName = `${user.id}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(fileName, bytes, {
        contentType,
        upsert: false,
      });

    if (uploadError) {
      return json(500, { error: "Upload failed: " + uploadError.message });
    }

    const { data: urlData } = supabase.storage
      .from(BUCKET_NAME)
      .getPublicUrl(fileName);

    return json(200, { url: urlData.publicUrl });
  } catch (err) {
    return json(500, { error: (err as Error).message });
  }
});
