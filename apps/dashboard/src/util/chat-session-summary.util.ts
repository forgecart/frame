/** Stands in place of a title that is missing. */
const UNTITLED_SESSION_TITLE = "Untitled conversation";

/** A sign that leaves a mark on the page: no blank, and none of those that only steer the text. */
const SHOWS = /[^\s\p{Cc}\p{Default_Ignorable_Code_Point}]/u;

/** The title of a conversation as it is, or the words for one in which nothing can be seen. */
export function threadTitleOf(title: string): string {
  return SHOWS.test(title) ? title : UNTITLED_SESSION_TITLE;
}
