#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const UPSTREAM_REPO_URL = 'https://github.com/mattpocock/skills.git';
const UPSTREAM_HOMEPAGE = 'https://github.com/mattpocock/skills';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const options = {
    upstreamDir: null,
    noBump: false,
    dryRun: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--upstream-dir') {
      const value = argv[i + 1];
      if (!value) {
        throw new Error('--upstream-dir requires a directory path');
      }
      options.upstreamDir = path.resolve(value);
      i += 1;
    } else if (arg === '--no-bump') {
      options.noBump = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '-h' || arg === '--help') {
      console.log(
        'Usage: node scripts/sync.mjs [--upstream-dir <path>] [--no-bump] [--dry-run]',
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function unquoteYamlScalar(raw) {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    const inner = trimmed.slice(1, -1);
    return trimmed.startsWith('"')
      ? inner.replace(/\\"/g, '"').replace(/\\\\/g, '\\')
      : inner.replace(/''/g, "'");
  }
  return trimmed;
}

/**
 * Parse top-level YAML frontmatter fields we care about (`name`, `description`)
 * while preserving the raw frontmatter text and markdown body.
 */
function splitFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n([\s\S]*))?$/);
  if (!match) {
    return { hasFrontmatter: false, rawYaml: '', body: markdown };
  }
  return {
    hasFrontmatter: true,
    rawYaml: match[1],
    body: match[2] ?? '',
  };
}

function parseSimpleYamlField(rawYaml, fieldName) {
  const lines = rawYaml.split(/\r?\n/);
  const keyPrefix = `${fieldName}:`;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.startsWith(keyPrefix)) continue;

    const rest = line.slice(keyPrefix.length).trim();
    if (rest === '>' || rest === '>-' || rest === '|' || rest === '|-') {
      const blockLines = [];
      let indent = null;
      for (let j = i + 1; j < lines.length; j += 1) {
        const nextLine = lines[j];
        if (nextLine.trim() === '') {
          blockLines.push('');
          continue;
        }
        const leadingMatch = nextLine.match(/^([ \t]+)/);
        if (!leadingMatch) break;
        if (indent === null) indent = leadingMatch[1].length;
        blockLines.push(nextLine.slice(Math.min(indent, nextLine.length)));
      }
      const joined = rest.startsWith('>')
        ? blockLines.join(' ').replace(/\s+/g, ' ').trim()
        : blockLines.join('\n').trim();
      return joined;
    }

    return unquoteYamlScalar(rest);
  }

  return '';
}

function replaceOrInsertYamlField(rawYaml, fieldName, formattedValue) {
  const lines = rawYaml ? rawYaml.split(/\r?\n/) : [];
  const keyPrefix = `${fieldName}:`;
  const output = [];
  let replaced = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!replaced && line.startsWith(keyPrefix)) {
      output.push(`${fieldName}: ${formattedValue}`);
      replaced = true;
      const rest = line.slice(keyPrefix.length).trim();
      if (rest === '>' || rest === '>-' || rest === '|' || rest === '|-') {
        while (i + 1 < lines.length) {
          const next = lines[i + 1];
          if (next.trim() !== '' && !/^[ \t]+/.test(next)) break;
          i += 1;
        }
      }
    } else {
      output.push(line);
    }
  }

  if (!replaced) {
    output.push(`${fieldName}: ${formattedValue}`);
  }

  return output.join('\n');
}

function deriveFallbackDescription(body, skillName) {
  const lines = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !line.startsWith('```'));
  if (lines.length === 0) {
    return `Antigravity skill ${skillName} from mattpocock/skills.`;
  }
  return lines[0].slice(0, 200);
}

/**
 * Normalize SKILL.md so Antigravity always finds valid frontmatter with
 * `name` matching the folder name and a non-empty `description`.
 */
function normalizeSkillMarkdown(rawMarkdown, skillName) {
  const { hasFrontmatter, rawYaml, body } = splitFrontmatter(rawMarkdown);
  let yaml = rawYaml;
  let changed = false;

  if (!hasFrontmatter) {
    const fallbackDesc = deriveFallbackDescription(body, skillName);
    const normalized = `---\nname: ${skillName}\ndescription: ${JSON.stringify(fallbackDesc)}\n---\n\n${body.replace(/^\r?\n+/, '')}`;
    return { content: normalized, description: fallbackDesc, repaired: true };
  }

  const existingName = parseSimpleYamlField(yaml, 'name');
  let existingDesc = parseSimpleYamlField(yaml, 'description');

  if (existingName !== skillName) {
    yaml = replaceOrInsertYamlField(yaml, 'name', skillName);
    changed = true;
  }

  if (!existingDesc) {
    existingDesc = deriveFallbackDescription(body, skillName);
    yaml = replaceOrInsertYamlField(
      yaml,
      'description',
      JSON.stringify(existingDesc),
    );
    changed = true;
  }

  if (!changed) {
    return { content: rawMarkdown, description: existingDesc, repaired: false };
  }

  return {
    content: `---\n${yaml}\n---\n${body}`,
    description: existingDesc,
    repaired: true,
  };
}

function copyDirectoryFiltered(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === '.DS_Store' || entry.name === '.git') continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryFiltered(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    } else if (entry.isSymbolicLink()) {
      const realPath = fs.realpathSync(srcPath);
      const stat = fs.statSync(realPath);
      if (stat.isDirectory()) {
        copyDirectoryFiltered(realPath, destPath);
      } else if (stat.isFile()) {
        fs.copyFileSync(realPath, destPath);
      }
    }
  }
}

function collectFilesSorted(rootDir, currentDir = rootDir, result = []) {
  if (!fs.existsSync(currentDir)) return result;
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name === '.DS_Store' || entry.name === '.git') continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFilesSorted(rootDir, fullPath, result);
    } else if (entry.isFile()) {
      const relPosix = path.relative(rootDir, fullPath).split(path.sep).join('/');
      result.push({ relPosix, fullPath });
    }
  }
  return result;
}

function computeContentFingerprint(skillsDir, licenseFile) {
  const hash = createHash('sha256');
  const files = collectFilesSorted(skillsDir);
  for (const file of files) {
    hash.update(`skill:${file.relPosix}\0`);
    hash.update(fs.readFileSync(file.fullPath));
    hash.update('\0');
  }
  if (fs.existsSync(licenseFile)) {
    hash.update('file:LICENSE\0');
    hash.update(fs.readFileSync(licenseFile));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function resolveSafeUpstreamSkillPath(upstreamRoot, rawEntry) {
  if (typeof rawEntry !== 'string' || !rawEntry.trim()) {
    throw new Error(`Invalid skill entry in upstream plugin.json: ${String(rawEntry)}`);
  }
  const resolved = path.resolve(upstreamRoot, rawEntry);
  const rel = path.relative(upstreamRoot, resolved);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Unsafe skill path escapes upstream root: ${rawEntry}`);
  }
  return { resolved, relPosix: rel.split(path.sep).join('/') };
}

function bumpPatchVersion(version) {
  const match = String(version ?? '').trim().match(/^(\d+)\.(\d+)\.(\d+)(.*)$/);
  if (!match) {
    throw new Error(`Invalid semver version in plugin.json: ${String(version)}`);
  }
  const [, major, minor, patch, suffix] = match;
  return `${major}.${minor}.${Number(patch) + 1}${suffix}`;
}

function escapeMarkdownTableCell(text) {
  return String(text ?? '')
    .replace(/\r?\n+/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

function updateReadmeSkillsTable(readmePath, skillsMetadata) {
  const startMarker = '<!-- SKILLS:START -->';
  const endMarker = '<!-- SKILLS:END -->';
  const content = fs.readFileSync(readmePath, 'utf8');
  const startIdx = content.indexOf(startMarker);
  const endIdx = content.indexOf(endMarker);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error('README.md is missing valid <!-- SKILLS:START --> / <!-- SKILLS:END --> markers');
  }

  const rows = [
    '| Skill | Bucket | Description |',
    '| :--- | :--- | :--- |',
    ...skillsMetadata.map((item) => {
      const bucket = item.sourcePath.split('/')[1] ?? '-';
      return `| \`${item.name}\` | \`${bucket}\` | ${escapeMarkdownTableCell(item.description)} |`;
    }),
  ].join('\n');

  const updated =
    content.slice(0, startIdx + startMarker.length) +
    '\n' +
    rows +
    '\n' +
    content.slice(endIdx);

  fs.writeFileSync(readmePath, updated, 'utf8');
}

function getGitHeadCommit(dir) {
  try {
    return execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const tempDirsToClean = [];

  try {
    let upstreamRoot = options.upstreamDir;
    if (!upstreamRoot) {
      const cloneDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mattpocock-skills-'));
      tempDirsToClean.push(cloneDir);
      console.log(`Cloning ${UPSTREAM_REPO_URL} into ${cloneDir}...`);
      execFileSync(
        'git',
        ['clone', '--depth', '1', UPSTREAM_REPO_URL, cloneDir],
        { stdio: 'inherit' },
      );
      upstreamRoot = cloneDir;
    }

    const upstreamManifestPath = path.join(upstreamRoot, '.claude-plugin', 'plugin.json');
    if (!fs.existsSync(upstreamManifestPath)) {
      throw new Error(`Upstream manifest not found: ${upstreamManifestPath}`);
    }

    const upstreamManifest = JSON.parse(fs.readFileSync(upstreamManifestPath, 'utf8'));
    if (!Array.isArray(upstreamManifest.skills) || upstreamManifest.skills.length === 0) {
      throw new Error('Upstream .claude-plugin/plugin.json contains no skills array');
    }

    const stagingRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-skills-stage-'));
    tempDirsToClean.push(stagingRoot);
    const stagedSkillsDir = path.join(stagingRoot, 'skills');
    fs.mkdirSync(stagedSkillsDir, { recursive: true });

    const seenNames = new Map();
    const skillsMetadata = [];

    for (const rawEntry of upstreamManifest.skills) {
      const { resolved, relPosix } = resolveSafeUpstreamSkillPath(upstreamRoot, rawEntry);
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
        throw new Error(`Promoted skill directory does not exist: ${relPosix}`);
      }

      const skillName = path.basename(resolved);
      if (seenNames.has(skillName)) {
        throw new Error(
          `Duplicate skill name "${skillName}" from "${seenNames.get(skillName)}" and "${relPosix}"`,
        );
      }
      seenNames.set(skillName, relPosix);

      const skillMdSrc = path.join(resolved, 'SKILL.md');
      if (!fs.existsSync(skillMdSrc)) {
        throw new Error(`Missing SKILL.md in promoted skill: ${relPosix}`);
      }

      const stagedSkillDir = path.join(stagedSkillsDir, skillName);
      copyDirectoryFiltered(resolved, stagedSkillDir);

      const stagedSkillMdPath = path.join(stagedSkillDir, 'SKILL.md');
      const rawSkillMd = fs.readFileSync(stagedSkillMdPath, 'utf8');
      const normalized = normalizeSkillMarkdown(rawSkillMd, skillName);
      if (normalized.repaired) {
        console.warn(`Normalized SKILL.md frontmatter for "${skillName}"`);
        fs.writeFileSync(stagedSkillMdPath, normalized.content, 'utf8');
      }

      skillsMetadata.push({
        name: skillName,
        sourcePath: relPosix,
        description: normalized.description,
      });
    }

    skillsMetadata.sort((a, b) => a.name.localeCompare(b.name));

    const upstreamLicense = path.join(upstreamRoot, 'LICENSE');
    const stagedLicense = path.join(stagingRoot, 'LICENSE');
    if (fs.existsSync(upstreamLicense)) {
      fs.copyFileSync(upstreamLicense, stagedLicense);
    }

    const targetSkillsDir = path.join(REPO_ROOT, 'skills');
    const targetLicense = path.join(REPO_ROOT, 'LICENSE');
    const syncStatePath = path.join(REPO_ROOT, 'scripts', 'sync-state.json');

    const prevSkillsExisted =
      fs.existsSync(targetSkillsDir) && fs.readdirSync(targetSkillsDir).length > 0;
    const prevFingerprint = computeContentFingerprint(targetSkillsDir, targetLicense);
    const nextFingerprint = computeContentFingerprint(stagedSkillsDir, stagedLicense);

    if (prevFingerprint === nextFingerprint && fs.existsSync(syncStatePath)) {
      console.log('No changes detected.');
      return;
    }

    let prevSkillNames = new Set();
    if (fs.existsSync(syncStatePath)) {
      try {
        const prevState = JSON.parse(fs.readFileSync(syncStatePath, 'utf8'));
        for (const s of prevState.skills ?? []) {
          prevSkillNames.add(s.name);
        }
      } catch {
        // Ignore malformed prior state file.
      }
    } else if (fs.existsSync(targetSkillsDir)) {
      for (const entry of fs.readdirSync(targetSkillsDir, { withFileTypes: true })) {
        if (entry.isDirectory()) prevSkillNames.add(entry.name);
      }
    }

    const nextSkillNames = new Set(skillsMetadata.map((s) => s.name));
    const added = [...nextSkillNames].filter((n) => !prevSkillNames.has(n));
    const removed = [...prevSkillNames].filter((n) => !nextSkillNames.has(n));

    if (options.dryRun) {
      console.log(
        `[dry-run] Would sync ${skillsMetadata.length} skills (added: ${added.length}, removed: ${removed.length}).`,
      );
      return;
    }

    fs.rmSync(targetSkillsDir, { recursive: true, force: true });
    copyDirectoryFiltered(stagedSkillsDir, targetSkillsDir);

    if (fs.existsSync(stagedLicense)) {
      fs.copyFileSync(stagedLicense, targetLicense);
    }

    const pluginJsonPath = path.join(REPO_ROOT, 'plugin.json');
    const pluginJson = JSON.parse(fs.readFileSync(pluginJsonPath, 'utf8'));
    if (!options.noBump && prevSkillsExisted) {
      pluginJson.version = bumpPatchVersion(pluginJson.version);
      fs.writeFileSync(pluginJsonPath, `${JSON.stringify(pluginJson, null, 2)}\n`, 'utf8');
    }

    const syncState = {
      upstreamRepo: UPSTREAM_HOMEPAGE,
      upstreamCommit: getGitHeadCommit(upstreamRoot),
      skillCount: skillsMetadata.length,
      skills: skillsMetadata,
    };
    fs.writeFileSync(syncStatePath, `${JSON.stringify(syncState, null, 2)}\n`, 'utf8');

    const readmePath = path.join(REPO_ROOT, 'README.md');
    updateReadmeSkillsTable(readmePath, skillsMetadata);

    console.log(
      `Synced ${skillsMetadata.length} skills at v${pluginJson.version} (added: ${added.length}, removed: ${removed.length}).`,
    );
    if (added.length > 0) console.log(`  Added: ${added.join(', ')}`);
    if (removed.length > 0) console.log(`  Removed: ${removed.join(', ')}`);
  } finally {
    for (const dir of tempDirsToClean) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}

main();
