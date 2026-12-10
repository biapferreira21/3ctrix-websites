import regions from "@/content/events/country-regions.json";
const fold = (v: unknown) =>
  String(v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
const cities: Record<string, string> = {
  amesterdao: "Amsterdam",
  munique: "Munich",
  lisboa: "Lisbon",
  londres: "London",
  "nova iorque": "New York",
  hanover: "Hanover",
  marraquexe: "Marrakesh",
  copenhaga: "Copenhagen",
  estocolmo: "Stockholm",
  genebra: "Geneva",
  varsovia: "Warsaw",
  viena: "Vienna",
  praga: "Prague",
  atenas: "Athens",
  pequim: "Beijing",
  xangai: "Shanghai",
  zurique: "Zurich",
  hamburgo: "Hamburg",
  bucareste: "Bucharest",
  belgrado: "Belgrade",
  joanesburgo: "Johannesburg",
  "cidade do cabo": "Cape Town",
  "cidade do mexico": "Mexico City",
  roma: "Rome",
  "sao paulo": "São Paulo",
  antwerpen: "Antwerp",
};
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
let known:
  | Promise<{
      events: {
        city: string;
        countryCode: string;
        coordinates: [number, number] | null;
        precision: string;
      }[];
    }>
  | undefined;
let points: Promise<Record<string, [number, number]>> | undefined;
export async function resolveEventLocation<T extends Record<string, unknown>>(
  input: T,
): Promise<T> {
  const e: Record<string, unknown> = { ...input };
  const raw = String(e.city || "").replace(/,\s*[A-Z]{2}$/, "");
  e.city = cities[fold(raw)] || raw || "TBA";
  const aliases: Record<string, string> = {
    usa: "US",
    "united states of america": "US",
    eua: "US",
    uk: "GB",
    england: "GB",
    portugal: "PT",
    portuguesa: "PT",
  };
  let code = String(e.countryCode || "").toUpperCase();
  if (!code)
    code =
      aliases[fold(e.country)] ||
      Object.keys(regions).find(
        (c) => fold(countryNames.of(c)) === fold(e.country),
      ) ||
      "";
  e.countryCode = code;
  e.region = "AE SA QA BH KW OM IL JO LB PS SY IQ IR YE TR"
    .split(" ")
    .includes(code)
    ? "Middle East"
    : (
        {
          EU: "Europe",
          NA: "Americas",
          SA: "Americas",
          AS: "Asia",
          AF: "Africa",
          OC: "Oceania",
        } as Record<string, string>
      )[regions[code as keyof typeof regions]] || "";
  if (code) e.country = countryNames.of(code) || e.country;
  if (e.format === "Online") {
    e.coordinates = null;
    e.precision = "unlocated";
    return e as T;
  }
  if (
    Array.isArray(e.coordinates) &&
    e.coordinates.length === 2 &&
    e.coordinates.every(Number.isFinite)
  )
    return e as T;
  try {
    known ??= fetch("/api/events/catalogue", { cache: "no-store" }).then(
      (r) => {
        if (!r.ok) throw Error();
        return r.json();
      },
    );
    const match = (await known).events.find(
      (k) =>
        k.countryCode === code &&
        fold(k.city) === fold(e.city) &&
        k.precision === "city" &&
        k.coordinates,
    );
    if (match) {
      e.coordinates = match.coordinates;
      e.precision = "city";
      e.city = match.city;
      return e as T;
    }
  } catch {
    known = undefined;
  }
  if (code)
    try {
      points ??= fetch("/events/countries.geojson")
        .then((r) => r.json())
        .then((world) =>
          Object.fromEntries(
            world.features.map((f: { properties: Record<string, unknown> }) => [
              f.properties.ISO_A2_EH,
              [f.properties.LABEL_Y, f.properties.LABEL_X],
            ]),
          ),
        );
      const point = (await points)[code];
      if (point?.every(Number.isFinite)) {
        e.coordinates = point;
        e.precision = "country";
        return e as T;
      }
    } catch {
      points = undefined;
    }
  e.coordinates = null;
  e.precision = "unlocated";
  return e as T;
}
