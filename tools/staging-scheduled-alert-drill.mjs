import { pathToFileURL } from 'node:url';

const windowMs = 40 * 60 * 1000;

export function drillStatus(slot, now = Date.now()) {
  if (typeof slot !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:23:00Z$/.test(slot)) {
    return 'invalid';
  }
  const start = Date.parse(slot);
  if (!Number.isFinite(start) || new Date(start).toISOString() !== slot.replace('Z', '.000Z')) {
    return 'invalid';
  }
  return now >= start && now < start + windowMs ? 'armed' : 'outside-window';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const status = drillStatus(process.env.STAGING_ALERT_DRILL_AT);
  if (status === 'armed') {
    console.error(
      'Intentional scheduled staging alert drill. No credentials or staging requests used.',
    );
    process.exitCode = 1;
  } else if (status === 'invalid') {
    console.error('Staging alert drill slot is invalid; no drill ran.');
  } else {
    console.log('Outside the armed alert drill window; no drill ran.');
  }
}
