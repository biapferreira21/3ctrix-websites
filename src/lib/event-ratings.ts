export const ratingQuestions = [
  {
    key: "venue",
    label: "Venue",
    question: "How was the space?",
    weight: 10,
    color: "lilac",
  },
  {
    key: "speakers",
    label: "Speakers",
    question: "How good were the talks?",
    weight: 15,
    color: "mint",
  },
  {
    key: "networking",
    label: "Networking",
    question: "Did you make useful connections?",
    weight: 20,
    color: "gold",
  },
  {
    key: "exhibitors",
    label: "Stands",
    question: "Were the exhibitors worth exploring?",
    weight: 10,
    color: "rose",
  },
  {
    key: "programme",
    label: "Programme",
    question: "Was the agenda worth your time?",
    weight: 15,
    color: "lilac",
  },
  {
    key: "organisation",
    label: "Organisation",
    question: "How smoothly did everything run?",
    weight: 10,
    color: "mint",
  },
  {
    key: "value",
    label: "Value",
    question: "Was it worth the time and money?",
    weight: 10,
    color: "gold",
  },
  {
    key: "learning",
    label: "Takeaways",
    question: "Did you leave with useful ideas and skills?",
    weight: 10,
    color: "rose",
  },
] as const;
export type RatingKey = (typeof ratingQuestions)[number]["key"];
export type RatingScores = Partial<Record<RatingKey, number | null>>;
export type RatingSummary = {
  count: number;
  effectiveCount: number;
  mean: number;
  dimensions: Partial<Record<RatingKey, { mean: number; count: number }>>;
};
export type OwnRating = { scores: RatingScores };
export type RatedEvent = {
  id: string;
  name: string;
  city: string;
  countryCode: string;
};
// Annual editions in the same city share feedback. A series in another city
// keeps its own venue/networking experience, even if it shares social reach.
export function ratingSubject(event: RatedEvent) {
  const clean = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "");
  return [
    clean(event.name.replace(/\b20\d{2}\b/g, "")) || event.id,
    event.countryCode.toLowerCase() || "tba",
    clean(event.city) || "tba",
  ].join(":");
}
export function communityIndex(base: number, rating?: RatingSummary) {
  if (
    !rating ||
    !Number.isFinite(rating.mean) ||
    rating.mean < 0 ||
    rating.mean > 10 ||
    !Number.isFinite(rating.effectiveCount) ||
    rating.effectiveCount <= 0 ||
    rating.count <= 0
  )
    return { score: base, community: null, influence: 0 };
  const n = Math.min(rating.count, rating.effectiveCount);
  // Five neutral 6/10 prior reviews resist extreme first votes. Community can
  // gradually supply up to 60% of the index; recent/full reviews count more.
  const community = ((rating.mean * n + 6 * 5) / (n + 5)) * 10;
  const influence = (0.6 * n) / (n + 20);
  return {
    score: Math.round(
      Math.max(
        0,
        Math.min(100, base * (1 - influence) + community * influence),
      ),
    ),
    community,
    influence,
  };
}
export function withEventRatings<T extends RatedEvent>(
  events: T[],
  summaries: Record<string, RatingSummary>,
) {
  return events.map((e) => ({ ...e, rating: summaries[ratingSubject(e)] }));
}
