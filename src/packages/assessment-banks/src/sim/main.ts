import { DEFAULT_RESPONDENTS, DEFAULT_SEED } from './config.js';
import { runSimulation } from './report.js';

const respondents = Number(process.argv[2]) || DEFAULT_RESPONDENTS;
const seed = Number(process.argv[3]) || DEFAULT_SEED;
process.stdout.write(runSimulation({ respondents, seed }));
