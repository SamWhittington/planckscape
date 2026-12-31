import { serve } from '../../worker/serve';
import { around } from './kernel';

const work = { around };
export type Work = typeof work;
serve(work);
