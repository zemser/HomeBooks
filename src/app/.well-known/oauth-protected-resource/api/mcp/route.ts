import {
  buildProtectedResourceMetadataOptionsResponse,
  buildProtectedResourceMetadataResponse,
} from "@/features/mcp/oauth";

export async function GET(request: Request) {
  return buildProtectedResourceMetadataResponse(request);
}

export function OPTIONS() {
  return buildProtectedResourceMetadataOptionsResponse();
}
