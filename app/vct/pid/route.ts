import { pidTypeMetadata, publicOrigin } from "@/lib/pid-type";

/** SD-JWT VC type metadata of the test PID. Its URL is the credential's `vct`. */
export function GET(request: Request) {
  return Response.json(pidTypeMetadata(publicOrigin(request)), {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-cache",
    },
  });
}
