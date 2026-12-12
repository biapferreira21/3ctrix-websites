import { readEventSnapshot } from "@/lib/event-catalogue.server";
import { handleAtlasMcp } from "@/lib/event-mcp";
export const dynamic = "force-dynamic";
export const POST = (request: Request) =>
  handleAtlasMcp(request, readEventSnapshot);
export const GET = POST;
export const DELETE = POST;
export const OPTIONS = POST;
