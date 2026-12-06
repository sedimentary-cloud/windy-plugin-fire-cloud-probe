#!/usr/bin/env node
/**
 * Publish this plugin to windy-plugins.com manually.
 *
 * Usage (run on a machine that can reach node.windy.com):
 *
 *   WINDY_API_KEY=... npm run release
 *
 * Optional:
 *   WINDY_PLUGIN_REPO=owner/repo   # defaults to the `origin` GitHub remote
 *   WINDY_PLUGIN_OWNER=owner       # defaults to the repo owner
 *   WINDY_PUBLISH_DRY_RUN=1        # build + archive, skip the upload
 *
 * The API key is created at https://api.windy.com/keys (Windy Plugins API).
 * The upload response contains the plugin URL to share/install.
 *
 * GitHub Actions publishing is intentionally not added yet: this repository
 * currently depends on the private workspace package
 * `@sedimentary-cloud/cloud-genus` (`workspace:*`), which a standalone
 * `npm install` on a GitHub runner cannot resolve. Add the workflow once the
 * shared package has a public/published source.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = join(root, 'dist');
const archive = join(root, 'plugin.tar');
const dryRun = process.env.WINDY_PUBLISH_DRY_RUN === '1';

// Remove a stale archive from a previous interrupted run.
rmSync(archive, { force: true });

const fail = (message) => {
    console.error(message);
    process.exit(1);
};

const key = process.env.WINDY_API_KEY?.trim() ?? '';
if (!dryRun && !key) {
    fail(
        'WINDY_API_KEY is missing. Create a Windy Plugins API key at https://api.windy.com/keys',
    );
}

const repositoryFromOrigin = () => {
    try {
        const url = execFileSync('git', ['remote', 'get-url', 'origin'], {
            cwd: root,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
        const clean = url.replace(/\.git$/, '');
        const marker = 'github.com';
        const at = clean.lastIndexOf(marker);
        if (at < 0) return '';
        return clean.slice(at + marker.length).replace(/^[:/]+/, '');
    } catch {
        return '';
    }
};

const repo = process.env.WINDY_PLUGIN_REPO?.trim() || repositoryFromOrigin();
if (!repo || !repo.includes('/')) {
    fail(
        'WINDY_PLUGIN_REPO is missing. Use owner/repo, e.g. sedimentary-cloud/windy-plugin-fire-cloud-probe',
    );
}
const owner = process.env.WINDY_PLUGIN_OWNER?.trim() || repo.split('/')[0];

let sha = process.env.GITHUB_SHA?.slice(0, 7);
if (!sha) {
    try {
        sha = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
            cwd: root,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
    } catch {
        sha = 'local';
    }
}

console.log(`Building ${repo}@${sha}…`);
execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });

const info = { repositoryName: repo, commitSha: sha, repositoryOwner: owner };
const pluginPath = join(dist, 'plugin.json');
const plugin = JSON.parse(readFileSync(pluginPath, 'utf8'));

writeFileSync(join(dist, 'plugin-info.json'), `${JSON.stringify(info, null, 4)}\n`);
writeFileSync(pluginPath, `${JSON.stringify({ ...plugin, ...info }, null, 4)}\n`);

console.log('Creating plugin archive…');
execFileSync('tar', ['cf', archive, '--exclude=*.map', '--exclude=plugin.js', '-C', dist, '.'], {
    stdio: 'inherit',
});
const bytes = readFileSync(archive);
console.log(`Archive: ${archive} (${(bytes.length / 1024).toFixed(0)} KiB)`);

try {
    if (dryRun) {
        console.log('Dry run: skipping the upload.');
    } else {
        const form = new FormData();
        form.append(
            'plugin_archive',
            new Blob([bytes], { type: 'application/octet-stream' }),
            'plugin.tar',
        );

        console.log('Uploading to node.windy.com…');
        const response = await fetch('https://node.windy.com/plugins/v1.0/upload', {
            method: 'POST',
            headers: { 'x-windy-api-key': key },
            body: form,
        });
        const text = await response.text();

        console.log(`HTTP ${response.status}`);
        console.log(text);

        if (!response.ok) {
            process.exitCode = 1;
        } else {
            console.log(
                '\nDone. The response above contains the plugin URL (windy-plugins.com/.../plugin.min.js).',
            );
        }
    }
} finally {
    rmSync(archive, { force: true });
}
