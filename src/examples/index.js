import rollout from './rollout.js';
import onboard from './onboard.js';
import offboard from './offboard.js';
import outage from './outage.js';
import breach from './breach.js';
import checkup from './checkup.js';
export const EXAMPLES = [rollout, onboard, outage, offboard, breach, checkup];
export const isExample = (id) => EXAMPLES.some((d) => d.id === id);
