import { serve } from '../../worker/serve';
import { amplitude } from './quantum';

const work = { amplitude };
export type Work = typeof work;
serve(work);
