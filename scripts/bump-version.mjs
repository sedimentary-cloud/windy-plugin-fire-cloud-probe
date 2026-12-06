#!/usr/bin/env node
/**
 * Update only the plugin version. Never use a global string replacement on
 * package.json: dependency ranges can contain the same number.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
    console.error('Usage: npm run bump -- <major.minor.patch>');
    process.exit(1);
}

const packagePath = 'package.json';
const pkg = JSON.parse(readFileSync(packagePath, 'utf8'));
pkg.version = version;
writeFileSync(packagePath, `${JSON.stringify(pkg, null, 4)}\n`);

const configPath = 'src/pluginConfig.ts';
const config = readFileSync(configPath, 'utf8');
const pattern = /(version:\s*')[^']+(')/;
if (!pattern.test(config)) {
    console.error('Could not find version in src/pluginConfig.ts');
    process.exit(1);
}
writeFileSync(configPath, config.replace(pattern, `$1${version}$2`));
console.log(`version ${version} set in package.json and src/pluginConfig.ts`);
