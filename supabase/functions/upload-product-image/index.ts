import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey, X-Shop-Id, X-File-Ext",
};

const BUCKET_NAME = "shop-images";

const ALLOWED_EXT = new Set(["jpg", "jpeg", "png", "webp", "heic", "heif"]);
const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeExt(raw: string | null | undefined): string {
  const cleaned = (raw ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (ALLOWED_EXT.has(cleaned)) return cleaned === "jpeg" ? "jpg" : cleaned;
  return "jpg";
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
    let shopId: string | null = null;

    if (contentTypeHeader.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      shopId =
        (form.get("shop_id") as string | null) ??
        req.headers.get("X-Shop-Id") ??
        url.searchParams.get("shop_id");

      if (!file || typeof file === "string") {
        return json(400, { error: "No file uploaded" });
      }
      const fileObj = file as File;
      const nameExt = fileObj.name?.split(".").pop() ?? "";
      const typeExt = (fileObj.type ?? "").split("/").pop() ?? "";
      ext = normalizeExt(nameExt || typeExt);
      contentType = CONTENT_TYPE_BY_EXT[ext] ?? fileObj.type ?? "image/jpeg";
      bytes = await fileObj.arrayBuffer();
    } else {
      shopId = req.headers.get("X-Shop-Id") ?? url.searchParams.get("shop_id");
      ext = normalizeExt(
        req.headers.get("X-File-Ext") ?? url.searchParams.get("ext"),
      );
      contentType =
        CONTENT_TYPE_BY_EXT[ext] ?? (contentTypeHeader || "image/jpeg");
      bytes = await req.arrayBuffer();
    }

    if (!shopId) return json(400, { error: "No shop_id provided" });
    if (!bytes || bytes.byteLength === 0) {
      return json(400, { error: "Empty file" });
    }
    if (bytes.byteLength > 15 * 1024 * 1024) {
      return json(413, { error: "Image is too large (max 15MB)" });
    }

    // The upload below uses the service role, so ownership must be checked here.
    const { data: shop, error: shopError } = await supabase
      .from("shops")
      .select("id, business_id")
      .eq("id", shopId)
      .maybeSingle();
    if (shopError) return json(400, { error: shopError.message });
    if (!shop) return json(404, { error: "Shop not found" });
    if (!shop.business_id) {
      return json(400, { error: "Shop is not linked to a business" });
    }

    const { data: business, error: businessError } = await supabase
      .from("businesses")
      .select("user_id")
      .eq("id", shop.business_id)
      .maybeSingle();
    if (businessError) return json(400, { error: businessError.message });
    if (!business || business.user_id !== user.id) {
      return json(403, {
        error: "You don't have permission to change this shop",
      });
    }

    const fileName = `${shop.id}/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 10)}.${ext}`;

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
