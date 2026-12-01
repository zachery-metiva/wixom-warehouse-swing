import type { MeetupDefaults } from "./types";

/** Default wording for the post-to-Meetup/Facebook helper; editable in admin Settings. */
export const DEFAULT_MEETUP: MeetupDefaults = {
  titleLesson: "Modern Swing Lesson & Social",
  titleNoLesson: "{name}: Modern Swing Social",
  lessonHeading: "Swing Lesson",
  lessonText: "Details coming soon.",
  beginnerHeading: "Beginner Modern Swing Lesson",
  beginnerText: "Everything you need for your first dance.",
  additionalInfo: [
    "All experience levels are welcome, and no partner is required.",
    "{price} at the door (cash, Venmo or card).",
    "First time? Everyone signs a quick waiver on their first night: {waiver}",
    "{parking}",
    "All upcoming nights: {calendar}",
  ].join("\n"),
};
