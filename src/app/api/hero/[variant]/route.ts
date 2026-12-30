import { HERO_DESKTOP_JPEG_BASE64, HERO_MOBILE_JPEG_BASE64 } from "@/lib/heroImages";

export const dynamic = "force-static";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ variant: string }> },
) {
  const { variant } = await params;
  const base64 =
    variant === "desktop"
      ? HERO_DESKTOP_JPEG_BASE64
      : variant === "mobile"
        ? HERO_MOBILE_JPEG_BASE64
        : null;

  if (!base64) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(Buffer.from(base64, "base64"), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
