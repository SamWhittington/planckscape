import { serve } from '../../worker/serve';
import { films } from './film';

const work = { films };
export type Work = typeof work;
serve(work);
