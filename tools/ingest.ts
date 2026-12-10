import { seriesDefinitions } from '../packages/core/src/catalog';
import { ingestSeries } from './ingest-series';

async function main(): Promise<void> {
  const requested = process.argv[2];
  const selected = requested
    ? seriesDefinitions.filter((series) => series.id === requested)
    : seriesDefinitions;
  if (!selected.length) throw new Error('Unknown series ID');
  // Each series is an independent publication; a failure never replaces its last-good file.
  for (const definition of selected) {
    const snapshot = await ingestSeries(definition);
    console.log(
      JSON.stringify({
        status: 'success',
        series: definition.id,
        dataflow: snapshot.dataflow,
        request: snapshot.requestUrl,
        retrievedAt: snapshot.retrievedAt,
        count: snapshot.observations.length,
        checksum: snapshot.checksum,
      }),
    );
  }
}

main().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      status: 'failed',
      message: error instanceof Error ? error.message : 'Unknown error',
    }),
  );
  process.exitCode = 1;
});
