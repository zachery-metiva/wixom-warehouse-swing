export const CATEGORIES = ["Basics", "Passes", "Turns", "Whips", "Dips", "Aerials"] as const;
export const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"] as const;
export const LEVELS = ["All levels", "Beginner", "Intermediate", "Advanced"] as const;

export type Category = (typeof CATEGORIES)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];

export type CountRow = { c: string; t: string };
export type Mistake = { w: string; f: string };

export type Move = {
  id: string;
  slug: string;
  name: string;
  category: Category;
  difficulty: Difficulty;
  counts: number;
  summary: string;
  steps: string[];
  count_rows: CountRow[];
  mistakes: Mistake[];
  video_url: string | null;
  featured: boolean;
  published: boolean;
  sort: number;
  prereqs: string[]; // move ids
};

export type Faq = { id: string; question: string; answer: string; sort: number; published: boolean };

export type Instructor = {
  id: string;
  name: string;
  role: string;
  bio: string;
  headshot_url: string | null;
  sort: number;
  active: boolean;
};

export type Photo = {
  id: string;
  /** WebP for viewing */
  url: string;
  /** Full-resolution original for downloads (null for older uploads) */
  original_url: string | null;
  width: number | null;
  height: number | null;
  caption: string;
  taken_on: string | null;
  sort: number;
};

export type ScheduleItem = { time: string; label: string; blurb: string };

export type SiteSettings = {
  tagline: string;
  firstTimerStrip: boolean;
  email: string;
  locationName: string;
  locationNote: string;
  mapUrl: string;
  address: { street: string; suite: string; city: string; state: string; zip: string };
  monthlyPass: { price: number; label: string; enabled: boolean };
  schedule: ScheduleItem[];
  links: { meetup: string; instagram: string; facebook: string; discord: string; waiver: string };
  /** Extra buttons on the /links page, managed in admin Settings. */
  customLinks: { label: string; url: string }[];
  /** Default wording for the post-to-Meetup/Facebook helper (admin Settings). */
  meetup: MeetupDefaults;
};

export type MeetupDefaults = {
  /** Title for nights with a lesson. */
  titleLesson: string;
  /** Title for nights without one; {name} is the night's name. */
  titleNoLesson: string;
  /** Heading for the first lesson when the night has no topic. */
  lessonHeading: string;
  /** Text under it when the night has no description. */
  lessonText: string;
  beginnerHeading: string;
  beginnerText: string;
  /** One line each. {price}, {waiver}, {calendar}, {parking}, {address}, {site}. */
  additionalInfo: string;
};

export type Pricing = { door: number; student: number | null };

/** One night on the public calendar: either a real door-app event or a
 *  regular Tuesday generated from the weekly schedule. */
export type SiteEvent = {
  date: string; // YYYY-MM-DD
  name: string;
  topic: string;
  level: string;
  description: string;
  teachers: string;
  meetupUrl: string | null;
  fromDoorApp: boolean;
  /** 24h local (America/Detroit) start/end, "19:00" / "22:00" */
  start: string;
  end: string;
};

export const DIFF_COLOR: Record<Difficulty, string> = {
  Beginner: "var(--ws-level-beginner)",
  Intermediate: "var(--ws-level-intermediate)",
  Advanced: "var(--ws-level-advanced)",
};
