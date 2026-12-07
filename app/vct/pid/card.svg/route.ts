import { cardTemplate } from "@/lib/pid-type";

/** The SVG template wallets draw the test PID card with. */
export function GET() {
  return new Response(new Uint8Array(cardTemplate()), {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-cache",
    },
  });
}
