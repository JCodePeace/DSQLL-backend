// Removes PostgreSQL comments; text inside strings and quoted identifiers is kept.
// Not handled: nested /* */ comments, E'\'' escapes and $$ dollar quotes.

// Each alternative matches one token. The regex takes the earliest match, so a -- or /*
// inside a string is consumed as part of the string and never seen as a comment.
const TOKENS = new RegExp(
  [
    String.raw`'(?:[^']|'')*'`, // 'string literal', where '' is an escaped quote
    String.raw`"(?:[^"]|"")*"`, // "quoted identifier", where "" is an escaped quote
    String.raw`--[^\n]*`, // -- line comment, up to the newline (which is kept)
    String.raw`/\*[\s\S]*?\*/`, // /* block comment */, up to the first */
  ].join('|'),
  'g',
);

export function stripSqlComments(sql: string): string {
  return sql.replace(TOKENS, (token) => {
    if (token.startsWith('--')) {
      return '';
    }
    // A space, so that SELECT/**/1 does not become SELECT1.
    return token.startsWith('/*') ? ' ' : token;
  });
}
