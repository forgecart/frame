/**
 * A script that stands before the page the server draws, for the way back from
 * another site. The browser then puts what was typed into the text boxes, by their
 * order alone. Several pages stood here when it was typed, and only the last of them
 * is drawn now: the words of the first page would stand in this one. A page that is
 * loaded again gets nothing put into it.
 */
export const LOAD_AGAIN = `if (performance.getEntriesByType("navigation")[0]?.type === "back_forward") location.reload();`;
