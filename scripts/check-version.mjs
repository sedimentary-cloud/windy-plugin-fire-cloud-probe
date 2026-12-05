/**
 * Keep package.json and pluginConfig.ts versions in sync.
 *
 * Windy reads the version from pluginConfig, while npm releases read it from
 * package.json; drifting versions are easy to miss in a bundled plugin.
 */
import { readFile } from 'node:fs/promises';

const pkg = JSON.parse(
    await readFile(new URL('../package.json', import.meta.url), 'utf8'),
);
const config = await readFile(
    new URL('../src/pluginConfig.ts', import.meta.url),
    'utf8',
);
const match = /version:\s*['"]([^'"]+)['"]/.exec(config);

if (!match) {
    console.error('Could not find version in src/pluginConfig.ts');
    process.exit(1);
}
if (match[1] !== pkg.version) {
    console.error(
        `Version mismatch: package.json=${pkg.version}, pluginConfig.ts=${match[1]}`,
    );
    process.exit(1);
}
console.log(`version ${pkg.version} is consistent`);
