export type Observation = {
  period: string;
  value: number | null;
  valueText: string;
  status: string;
  comment: string;
  attributes: Record<string, string>;
};

export type Snapshot = {
  dataflow: string;
  seriesKey: string;
  retrievedAt: string;
  requestUrl: string;
  checksum: string;
  dimensions: Record<string, string>;
  observations: Observation[];
};

/** Statistical quarters have a natural, timezone-free ordering. */
export function quarterIndex(period: string): number | null {
  const match = /^(\d{4})-Q([1-4])$/.exec(period);
  return match ? Number(match[1]) * 4 + Number(match[2]) - 1 : null;
}

export function chartSegments(observations: Observation[]): Observation[][] {
  const segments: Observation[][] = [];
  let current: Observation[] = [];
  let previous: Observation | undefined;
  for (const observation of observations) {
    const position = quarterIndex(observation.period);
    const prevPosition = previous ? quarterIndex(previous.period) : null;
    if (position === null || observation.value === null || observation.status ||
        (previous && (prevPosition === null || position !== prevPosition + 1))) {
      if (current.length) segments.push(current);
      current = [];
    }
    // Flagged values remain in the table but are not connected across an unknown break.
    if (position !== null && observation.value !== null && !observation.status) {
      current.push(observation);
    }
    previous = observation;
  }
  if (current.length) segments.push(current);
  return segments;
}

export function missingQuarters(observations: Observation[]): number {
  let gaps = 0;
  for (let i = 1; i < observations.length; i++) {
    const current = quarterIndex(observations[i].period);
    const previous = quarterIndex(observations[i - 1].period);
    if (current !== null && previous !== null) gaps += Math.max(0, current - previous - 1);
  }
  return gaps;
}

export function selectRange(observations: Observation[], start: string, end: string): Observation[] {
  return observations.filter((observation) => observation.period >= start && observation.period <= end);
}

/** Quote every field and neutralise spreadsheet formula prefixes in textual cells. */
export function csvCell(value: string): string {
  const safe = /^[\s]*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function observationsCsv(snapshot: Snapshot, observations: Observation[]): string {
  const rows = [
    ['Source', 'Australian Bureau of Statistics', snapshot.requestUrl],
    ['Dataflow', snapshot.dataflow, 'Series', snapshot.seriesKey],
    ['Retrieved', snapshot.retrievedAt, 'Coverage in snapshot', `${snapshot.observations[0]?.period ?? 'unknown'} to ${snapshot.observations.at(-1)?.period ?? 'unknown'}`],
    ['Note', 'Coverage before the first returned period is unknown. ABS API beta data may be revised.'],
    ['Period', 'Index number', 'Status', 'Comment', 'Source attributes (JSON)'],
    ...observations.map((item) => [item.period, item.valueText, item.status, item.comment, JSON.stringify(item.attributes)]),
  ];
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
