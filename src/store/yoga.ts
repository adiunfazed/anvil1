/** Your own yoga templates (one list per account, on this phone and in the JSON backup). */
import { cleanFlow, type YogaFlow } from '../lib/yoga';
import { makeLog } from './daily';

const flows = makeLog<YogaFlow>('yogaFlows', cleanFlow, 100);
export const useFlows = flows.use;
export const getFlows = flows.get;
export const putFlow = flows.put;
export const removeFlow = flows.remove;
export const importFlows = flows.importAll;
