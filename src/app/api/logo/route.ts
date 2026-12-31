import { LOGO_JPEG_BASE64 } from "@/lib/logoImage";

export const dynamic = "force-static";

export async function GET() {
  return new Response(Buffer.from(LOGO_JPEG_BASE64, "base64"), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
