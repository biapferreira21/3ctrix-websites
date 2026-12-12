import { categories } from "@/lib/events";
const parameter = (
  name: string,
  description: string,
  schema: Record<string, unknown>,
) => ({ in: "query", name, description, required: false, schema });
export function GET() {
  return Response.json(
    {
      openapi: "3.1.0",
      info: {
        title: "3C Trix Events Atlas — public discovery",
        version: "1.0.0",
        description:
          "Read-only, public event discovery. No account or API key. Results come from the live catalogue. Cite each event's canonical url; confirm booking conditions with its organiser. Dates with status tba are unknown. No personal account data or raw social follower counts are returned.",
      },
      servers: [{ url: "https://3ctrix.com" }],
      paths: {
        "/events/event.json": {
          get: {
            operationId: "getTechnologyEvent",
            summary: "Read one event by its canonical slug or catalogue ID",
            parameters: [
              {
                in: "query",
                name: "event",
                required: true,
                schema: { type: "string", maxLength: 200 },
              },
            ],
            responses: {
              "200": {
                description: "Public event details.",
                content: {
                  "application/json": {
                    schema: { $ref: "#/components/schemas/Event" },
                  },
                },
              },
              "404": { description: "Event not found." },
            },
            security: [],
          },
        },
        "/events/feed.json": {
          get: {
            operationId: "findTechnologyEvents",
            summary: "Find upcoming conferences and technology events",
            parameters: [
              parameter(
                "q",
                "Word-prefix search, with AI/IA and common Portuguese city synonyms.",
                { type: "string", maxLength: 200 },
              ),
              parameter("category", "Event topic.", {
                type: "string",
                enum: categories,
              }),
              parameter("city", "English city name, case-insensitive.", {
                type: "string",
                maxLength: 120,
              }),
              parameter(
                "country",
                "ISO 3166-1 alpha-2 country code, e.g. PT, DE or GB.",
                { type: "string", pattern: "^[A-Za-z]{2}$" },
              ),
              parameter(
                "from",
                "Earliest overlapping date. Undated events are excluded when a date range is supplied.",
                { type: "string", format: "date" },
              ),
              parameter("to", "Latest overlapping date, inclusive.", {
                type: "string",
                format: "date",
              }),
              parameter(
                "dates",
                "upcoming includes ongoing events and dates TBA; confirmed requires confirmed dates; all includes past editions.",
                {
                  type: "string",
                  enum: ["upcoming", "confirmed", "tba", "all"],
                  default: "upcoming",
                },
              ),
              parameter("format", "Attendance format.", {
                type: "string",
                enum: ["in-person", "online", "hybrid"],
              }),
              parameter(
                "page",
                "One-based page. Follow the returned next URL until null.",
                { type: "integer", minimum: 1, maximum: 10000, default: 1 },
              ),
              parameter("limit", "Events per page.", {
                type: "integer",
                minimum: 1,
                maximum: 100,
                default: 50,
              }),
            ],
            responses: {
              "200": {
                description:
                  "Dated events first in chronological order, undated events last.",
                content: {
                  "application/json": {
                    schema: { $ref: "#/components/schemas/EventFeed" },
                  },
                },
              },
              "400": { description: "Invalid filters or pagination." },
              "503": {
                description:
                  "Temporarily unavailable. Retry after the Retry-After header.",
              },
            },
            security: [],
          },
        },
      },
      components: {
        schemas: {
          EventFeed: {
            type: "object",
            required: [
              "schemaVersion",
              "updatedAt",
              "asOf",
              "total",
              "page",
              "limit",
              "next",
              "events",
            ],
            properties: {
              schemaVersion: { type: "string" },
              updatedAt: { type: "string", format: "date" },
              asOf: { type: "string", format: "date" },
              total: { type: "integer" },
              page: { type: "integer" },
              limit: { type: "integer" },
              next: {
                type: ["string", "null"],
                description: "Absolute next-page URL or null.",
              },
              events: {
                type: "array",
                items: { $ref: "#/components/schemas/Event" },
              },
            },
          },
          Event: {
            type: "object",
            required: [
              "id",
              "name",
              "url",
              "categories",
              "startDate",
              "dateStatus",
              "locationPrecision",
              "officialUrl",
              "updatedAt",
            ],
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              url: {
                type: "string",
                format: "uri",
                description: "Canonical 3C Trix event page to cite.",
              },
              description: { type: "string" },
              categories: { type: "array", items: { type: "string" } },
              startDate: { type: ["string", "null"], format: "date" },
              endDate: { type: ["string", "null"], format: "date" },
              dateStatus: {
                type: "string",
                enum: ["confirmed", "provisional", "unverified", "tba"],
              },
              locationPrecision: {
                type: "string",
                enum: ["city", "country", "unlocated"],
              },
              city: { type: ["string", "null"] },
              countryCode: { type: ["string", "null"] },
              venue: { type: ["string", "null"] },
              address: { type: ["string", "null"] },
              officialUrl: { type: ["string", "null"] },
              ticketsUrl: { type: ["string", "null"] },
              updatedAt: { type: "string", format: "date" },
            },
          },
        },
      },
    },
    {
      headers: {
        "Cache-Control": "public, max-age=3600",
        "Access-Control-Allow-Origin": "*",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}
