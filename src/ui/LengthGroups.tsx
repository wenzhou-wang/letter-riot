import { Fragment, type ComponentChildren } from 'preact';
import { percent, type LengthStat } from '../core/stats';

interface Props<T> {
  stats: LengthStat[];
  items: T[];
  /** How many items to show, counted in list order. */
  limit: number;
  /** Also show lengths that have no items, such as a 0% row. */
  showEmpty: boolean;
  chip: (item: T) => ComponentChildren;
}

/** Word chips under a heading per length, with how much of that length was found. */
export function LengthGroups<T extends { word: string }>({ stats, items, limit, showEmpty, chip }: Props<T>) {
  const shown = items.slice(0, limit);
  return (
    <>
      {stats.map((s) => {
        const mine = shown.filter((item) => item.word.length === s.length);
        if (!mine.length && !showEmpty) return null;
        const pct = percent(s.found, s.total);
        return (
          <Fragment key={s.length}>
            <div class="group" role="img" aria-label={`${s.length} letters: ${s.found} of ${s.total} found, ${pct}%`}>
              <span class="len">{s.length} letters</span>
              <span class="gauge"><i style={{ width: `${pct}%` }} /></span>
              <b>{pct}%</b>
              <small>{s.found}/{s.total}</small>
            </div>
            {mine.map(chip)}
          </Fragment>
        );
      })}
    </>
  );
}
