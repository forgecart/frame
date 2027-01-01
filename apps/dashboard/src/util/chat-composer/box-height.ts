/** Fit the box to its words (capped by max-height in CSS); an empty box is one line again, at its top. */
export function fitBox(box: HTMLTextAreaElement): void {
  box.style.height = "auto";
  if (box.value === "") box.scrollTop = 0;
  else box.style.height = `${String(box.scrollHeight)}px`;
}
