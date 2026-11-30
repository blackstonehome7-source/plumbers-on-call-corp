import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getCard, makeVCard } from "../../../../lib/cards";

export async function GET(_request: Request, context: { params: Promise<{ employee: string }> }) {
  const { employee } = await context.params;
  const card = getCard(employee);
  if (!card) return new Response("Contact not found", { status: 404 });
  const photoJpegBase64 = await readFile(
    join(process.cwd(), "public/card-assets/poc-contact-photo.jpg"),
    "base64",
  );
  return new Response(makeVCard(card, photoJpegBase64), {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="${card.slug}.vcf"`,
      "Cache-Control": "public, max-age=0, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
