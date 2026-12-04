// Result comparison: columns by name, rows as multisets, or in order when the task requires it.

export interface ResultTable {
  columns: string[];
  rows: unknown[][];
  rowCount: number;
  truncated: boolean;
}

export interface ComparisonResult {
  isMatched: boolean;
  // Expected columns not in the student result, and student columns not expected.
  missingColumns: string[];
  extraColumns: string[];
  // Both in the column order of the reference.
  missingRows: unknown[][];
  extraRows: unknown[][];
  // Only for tasks with requiresOrder: the same rows in a different order.
  orderMismatch: boolean;
}

interface Difference<T> {
  missing: T[];
  extra: T[];
}

// Sandbox values are JSON-safe, so equal rows give equal keys.
function rowKey(row: unknown[]): string {
  return JSON.stringify(row);
}

// Multiset difference: duplicates count, so expected [a, a] against actual [a] misses one a.
function multisetDifference<T>(expected: T[], actual: T[], key: (item: T) => string): Difference<T> {
  const remaining = new Map<string, number>();
  for (const item of expected) {
    remaining.set(key(item), (remaining.get(key(item)) ?? 0) + 1);
  }

  const extra: T[] = [];
  for (const item of actual) {
    const count = remaining.get(key(item)) ?? 0;
    if (count > 0) {
      remaining.set(key(item), count - 1);
    } else {
      extra.push(item);
    }
  }

  const missing: T[] = [];
  for (const item of expected) {
    const count = remaining.get(key(item)) ?? 0;
    if (count > 0) {
      remaining.set(key(item), count - 1);
      missing.push(item);
    }
  }
  return { missing, extra };
}

// Puts row values in the target column order. The n-th column of a name maps to the n-th one
// of the same name, so duplicate names still line up. Requires the same column names on both sides.
function toColumnOrder(columns: string[], rows: unknown[][], targetColumns: string[]): unknown[][] {
  const positions = new Map<string, number[]>();
  for (const [index, name] of columns.entries()) {
    positions.set(name, [...(positions.get(name) ?? []), index]);
  }
  const order = targetColumns.map((name) => positions.get(name)?.shift() ?? -1);
  return rows.map((row) => order.map((index) => row[index]));
}

function hasDifference(difference: Difference<unknown>): boolean {
  return difference.missing.length > 0 || difference.extra.length > 0;
}

export function performComparison(
  result: ResultTable,
  reference: ResultTable,
  requiresOrder: boolean,
): ComparisonResult {
  const columns = multisetDifference(reference.columns, result.columns, (name) => name);
  if (hasDifference(columns)) {
    return {
      isMatched: false,
      missingColumns: columns.missing,
      extraColumns: columns.extra,
      missingRows: [],
      extraRows: [],
      orderMismatch: false,
    };
  }

  const rows = toColumnOrder(result.columns, result.rows, reference.columns);
  const difference = multisetDifference(reference.rows, rows, rowKey);
  const orderMismatch =
    requiresOrder &&
    !hasDifference(difference) &&
    rows.some((row, index) => rowKey(row) !== rowKey(reference.rows[index] ?? []));
  // A truncated result only matches one truncated at the same size.
  const sameSize = result.truncated === reference.truncated && result.rowCount === reference.rowCount;

  return {
    isMatched: sameSize && !hasDifference(difference) && !orderMismatch,
    missingColumns: [],
    extraColumns: [],
    missingRows: difference.missing,
    extraRows: difference.extra,
    orderMismatch,
  };
}
