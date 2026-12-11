// Output filter: blocks a model answer that contains the reference query.

export const BLOCKED_RESPONSE_MESSAGE =
  'This answer could not be shown because it gave away too much of the solution. Please try again.';

function normaliseWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function containsSolution(content: string, referenceQuery: string): boolean {
  const reference = normaliseWhitespace(referenceQuery).replace(/;+$/, '').trim();
  return normaliseWhitespace(content).includes(reference);
}
