/** Numbers, of which the one with the greatest worth is taken first. */
export class Heap {
  private readonly list: (readonly [item: number, worth: number])[] = [];

  add(item: number, worth: number): void {
    const { list } = this;
    const one = [item, worth] as const;
    let i = list.push(one) - 1;
    for (let up = (i - 1) >> 1; i > 0 && list[up][1] < worth; i = up, up = (i - 1) >> 1)
      list[i] = list[up];
    list[i] = one;
  }

  /** −1 if there is none. */
  take(): number {
    const { list } = this;
    const [top, last] = [list[0], list.pop()];
    if (!last) return -1;
    if (!list.length) return last[0];
    let i = 0;
    for (let k = 1; k < list.length; k = 2 * i + 1) {
      if (k + 1 < list.length && list[k + 1][1] > list[k][1]) k++;
      if (list[k][1] <= last[1]) break;
      list[i] = list[k];
      i = k;
    }
    list[i] = last;
    return top[0];
  }
}
