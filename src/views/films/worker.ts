import { serve } from '../../worker/serve';
import { further, search, type Films, type Found } from './film';

/** What was found last: while the hand moves the search goes on from there. At rest nothing depends on the way there. */
let last: Found | null = null;

const work = {
  films(first: readonly number[], second: readonly number[], fine: boolean): Films {
    last = (!fine && last && further(last, first, second)) || search(first, second, fine);
    return last.films;
  },
};
export type Work = typeof work;
serve(work);
