import { expect, it } from 'vitest';
import { isStagingArchivePath, matchesSignedInventory } from '../tools/restore-staging-archive.mjs';

it('only accepts regular export paths under dist', () => {
  expect(isStagingArchivePath('dist/')).toBe(true);
  expect(isStagingArchivePath('dist/_headers')).toBe(true);
  expect(isStagingArchivePath('dist/_expo/static/js/web/index-123.js')).toBe(true);
  for (const path of [
    '../dist/index.html',
    '/dist/index.html',
    'dist/../outside',
    'dist/.. /outside',
    'dist\\index.html',
    'dist/file:stream',
  ]) {
    expect(isStagingArchivePath(path)).toBe(false);
  }
});

it('compares a verified attestation predicate with the downloaded inventory, regardless of object key order', () => {
  const inventory = { bomFormat: 'CycloneDX', components: [{ type: 'file', name: 'index.html' }] };
  const results = [
    {
      verificationResult: {
        statement: { predicate: { components: inventory.components, bomFormat: 'CycloneDX' } },
      },
    },
  ];
  expect(matchesSignedInventory(results, inventory)).toBe(true);
  expect(matchesSignedInventory(results, { ...inventory, components: [] })).toBe(false);
  expect(matchesSignedInventory([], inventory)).toBe(false);
});
