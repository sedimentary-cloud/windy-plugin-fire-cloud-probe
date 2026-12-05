/**
 * Regenerate the Canvas renderer golden snapshot.
 *
 * Usage (after `tsc -p tsconfig.test.json`):
 *   node build-test/scripts/gen-render-golden.js
 *
 * Review the diff before committing: an unexpected change means the renderer
 * output changed.
 */

declare const require: (id: string) => any;
declare const process: { cwd(): string };

import { buildRenderGolden } from './test/renderFixture';

const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

const target = join(process.cwd(), 'scripts/fixtures/cross-section-render.golden.json');
writeFileSync(target, `${JSON.stringify(buildRenderGolden(), null, 2)}\n`);
console.log(`wrote ${target}`);
