import { NextResponse } from "next/server";
import { z } from "zod/v4";

import { getFinappAuthMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const revokeGrantSchema = z.object({
  clientId: z.string().trim().min(1),
});

export async function GET() {
  if (getFinappAuthMode() !== "supabase") {
    return NextResponse.json({ enabled: false, grants: [] });
  }

  const supabase = await createSupabaseServerClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { data, error } = await supabase.auth.oauth.listGrants();
  if (error) {
    return NextResponse.json({
      enabled: false,
      grants: [],
      notice:
        "Connected AI assistants will appear here once OAuth 2.1 Server is enabled in your Supabase project.",
    });
  }

  return NextResponse.json({
    enabled: true,
    grants: data ?? [],
  });
}

export async function DELETE(request: Request) {
  if (getFinappAuthMode() !== "supabase") {
    return NextResponse.json({ error: "OAuth grants are unavailable." }, { status: 404 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const parsed = revokeGrantSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "A valid clientId is required." }, { status: 400 });
  }

  const { error } = await supabase.auth.oauth.revokeGrant({
    clientId: parsed.data.clientId,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Could not revoke OAuth access." },
      { status: 400 },
    );
  }

  return NextResponse.json({ ok: true });
}
