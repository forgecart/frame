/** Whether the first part of an address is a language: the site reads any two small letters there as one. */
export function isReservedLocaleSegment(segment: string): boolean {
  return /^[a-z]{2}$/.test(segment);
}
