import { suiClient } from "../../../lib/sui-stellar/client";
import { readSuiName } from "../../../lib/suins";
import { lookupSuiName } from "../../../lib/suins-lookup";

/**
 * Where a SuiNS name points, for the forms that take a Sui recipient. Here rather than in the
 * browser because the browser has no Sui node of its own. Open to anyone: the answer is public.
 * Never cached, because the owner can repoint a name at any moment.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const name = readSuiName(new URL(request.url).searchParams.get("name") ?? "");
  const headers = { "cache-control": "no-store" };
  if (!name) {
    return Response.json({ error: "Send ?name= with a SuiNS name." }, { status: 400, headers });
  }
  const result = await lookupSuiName(name, suiClient().nameService);
  return Response.json(result, { headers });
}
