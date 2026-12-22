#!/usr/bin/env node
// Report facts about a project. Read-only: runs no project code and prints no file contents.
import { options, projectDir, run } from './lib/cli.mjs';
import { facts } from './lib/facts.mjs';

await run((argv) => ({ exit: 0, body: facts(projectDir(options(argv, ['project']).project)) }));
