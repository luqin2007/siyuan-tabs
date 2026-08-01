/**
 * Auto PR Script — creates a PR from the current working state.
 *
 * Usage: node scripts/auto-pr.js
 *
 * Requires: GH_TOKEN or GITHUB_TOKEN environment variable set to a
 * GitHub personal access token with `repo` scope.
 *
 * What it does:
 * 1. Stages all changes and commits (if any uncommitted changes)
 * 2. Creates a timestamped feature branch
 * 3. Pushes the branch
 * 4. Creates or updates a PR to main
 */

const { execSync } = require('child_process');
const fs = require('fs');

const GIT = 'C:/Program Files/Git/bin/git.exe';
const GH = 'C:/Program Files/GitHub CLI/gh.exe';
const REPO_DIR = __dirname + '/..';

function run(cmd, opts = {}) {
    console.log(`\n> ${cmd}`);
    return execSync(cmd, { cwd: REPO_DIR, encoding: 'utf8', ...opts });
}

function main() {
    // Check gh is available
    if (!fs.existsSync(GH)) {
        console.error('gh CLI not found at', GH);
        process.exit(1);
    }

    // Check git status
    const status = run(`"${GIT}" status --porcelain`);
    if (!status.trim()) {
        console.log('No changes to commit.');
        return;
    }

    // Stage all changes
    run(`"${GIT}" add -A`);

    // Get a meaningful commit message from the diff
    const diff = run(`"${GIT}" diff --cached --stat`);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const branchName = `auto/tabs-${timestamp}`;

    // Commit
    run(`"${GIT}" commit -m "auto: update tabs plugin\\n\\n${diff.replace(/"/g, '\\"')}"`);

    // Create and push branch
    run(`"${GIT}" checkout -b "${branchName}"`);
    run(`"${GIT}" push origin "${branchName}"`);

    // Create PR
    const prOutput = run(`"${GH}" pr create \
  --repo luqin2007/siyuan-tabs \
  --base main \
  --head "${branchName}" \
  --title "auto: update tabs plugin" \
  --body "Automated PR from Claude Code session.\\n\\n## Changes\\n\\n\`\`\`\\n${diff}\\n\`\`\`\\n\\n🤖 Generated with [Claude Code](https://claude.com/claude-code)"`, { stdio: 'pipe' });

    console.log('\n✅ PR created:', prOutput.trim());
}

try {
    main();
} catch (e) {
    console.error('Failed:', e.message);
    process.exit(1);
}