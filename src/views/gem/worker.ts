import { serve } from '../../worker/serve';
import { stoneOf } from './stone';

const work = { stoneOf };
export type Work = typeof work;
serve(work);
