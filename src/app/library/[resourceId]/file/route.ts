import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { ResourceError, getPdfDownloadUrl } from "@/server/resources/service";

// Checks ownership, then hands the browser a 60-second signed URL. The bucket itself is private.
export async function GET(_request: Request, ctx: RouteContext<"/library/[resourceId]/file">) {
  const { resourceId } = await ctx.params;
  if (!z.uuid().safeParse(resourceId).success) return new NextResponse("Not found", { status: 404 });

  const user = await getCurrentUser();
  try {
    const url = await getPdfDownloadUrl(user.id, resourceId);
    const response = NextResponse.redirect(url, 303);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    if (error instanceof ResourceError && error.code === "NOT_FOUND") return new NextResponse("Not found", { status: 404 });
    throw error;
  }
}
