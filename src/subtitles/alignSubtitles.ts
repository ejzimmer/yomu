import type { Cue } from './parseSubtitles.ts';

export type AlignOptions = {
  /** How far the whole file may be shifted, in ms, when looking for its overall position. */
  maxShift?: number;
  /** How far one run of cues may move from that overall position, in ms. */
  maxRunShift?: number;
  /** Grid the search moves cues along, in ms. */
  step?: number;
  /** Cost of starting a new run with its own shift, as ms of overlap the new shift must gain. */
  runPenalty?: number;
};

export type AlignedRun = {
  /** Index of the first cue, in start order, that this shift applies to. */
  fromCue: number;
  offset: number;
};

export type Alignment = {
  cues: Cue[];
  runs: AlignedRun[];
  /** Share of the shifted cues' time that the reference also has a cue on, from 0 to 1. */
  overlap: number;
};

const DEFAULTS = {
  maxShift: 10 * 60_000,
  maxRunShift: 3 * 60_000,
  step: 200,
  runPenalty: 8000,
};

const FINE_STEP = 10;
const EDGE_WINDOW = 400;
const EDGE_WEIGHT = 1000;
const MIN_LANDED_IN_RUN = 3;

function findFirstIndexAbove(sorted: ArrayLike<number>, value: number) {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle] <= value) low = middle + 1;
    else high = middle;
  }
  return low;
}

function measureDistanceToNearest(sorted: number[], time: number) {
  const index = findFirstIndexAbove(sorted, time);
  const after = index < sorted.length ? sorted[index] - time : Infinity;
  const before = index > 0 ? time - sorted[index - 1] : Infinity;
  return Math.min(after, before);
}

/**
 * The reference's cues, for asking how well a shifted cue sits on them. A cue "lands" when it is
 * mostly on top of the reference's cues and one of its edges lines up with one of theirs; a cue
 * that doesn't land scores nothing, since sitting on top of unrelated lines means nothing.
 */
class ReferenceTiming {
  private readonly coveredStarts: number[] = [];
  private readonly coveredEnds: number[] = [];
  private readonly coveredBefore: number[] = [];
  private readonly cueStarts: number[];
  private readonly cueEnds: number[];

  constructor(reference: Cue[]) {
    const sorted = [...reference].sort(
      (first, second) => first.start - second.start,
    );
    let total = 0;
    for (const { start, end } of sorted) {
      const last = this.coveredEnds.length - 1;
      if (last >= 0 && start <= this.coveredEnds[last]) {
        if (end > this.coveredEnds[last]) {
          total += end - this.coveredEnds[last];
          this.coveredEnds[last] = end;
        }
        continue;
      }
      this.coveredStarts.push(start);
      this.coveredEnds.push(end);
      this.coveredBefore.push(total);
      total += end - start;
    }
    this.cueStarts = sorted.map((cue) => cue.start);
    this.cueEnds = sorted
      .map((cue) => cue.end)
      .sort((first, second) => first - second);
  }

  private measureCoveredUntil(time: number) {
    const index = findFirstIndexAbove(this.coveredStarts, time) - 1;
    if (index < 0) return 0;
    return (
      this.coveredBefore[index] +
      Math.min(time, this.coveredEnds[index]) -
      this.coveredStarts[index]
    );
  }

  measureOverlap(from: number, to: number) {
    return this.measureCoveredUntil(to) - this.measureCoveredUntil(from);
  }

  scoreCue(cue: Cue, offset: number) {
    const start = cue.start + offset;
    const end = cue.end + offset;
    const overlap = this.measureOverlap(start, end);
    const startDistance = measureDistanceToNearest(this.cueStarts, start);
    const endDistance = measureDistanceToNearest(this.cueEnds, end);
    if (
      overlap < (end - start) / 2 ||
      Math.min(startDistance, endDistance) > EDGE_WINDOW
    )
      return 0;
    const scoreEdge = (distance: number) =>
      Math.max(0, 1 - distance / EDGE_WINDOW);
    return (
      overlap +
      EDGE_WEIGHT * (scoreEdge(startDistance) + scoreEdge(endDistance))
    );
  }

  scoreCues(cues: Cue[], offset: number, from = 0, to = cues.length) {
    let total = 0;
    for (let cueIndex = from; cueIndex < to; cueIndex++)
      total += this.scoreCue(cues[cueIndex], offset);
    return total;
  }
}

function findBestOffset(
  score: (offset: number) => number,
  centre: number,
  radius: number,
  step: number,
) {
  let best = centre;
  let bestScore = -Infinity;
  for (
    let offset = centre - radius;
    offset <= centre + radius;
    offset += step
  ) {
    const offsetScore = score(offset);
    if (offsetScore > bestScore) {
      bestScore = offsetScore;
      best = offset;
    }
  }
  return best;
}

/**
 * Gives every cue a shift, choosing shifts that make the cues land on the reference, with a cost
 * each time the shift changes. Cues that land have to stay in order: a run can't start before a cue
 * that has already landed. Cues that land nowhere don't count, because the part of the episode
 * they belong to may be missing from the reference.
 */
function chooseCueOffsets(
  cues: Cue[],
  reference: ReferenceTiming,
  centre: number,
  radius: number,
  step: number,
  runPenalty: number,
) {
  const offsetCount = Math.floor((2 * radius) / step) + 1;
  const offsetAt = (offsetIndex: number) =>
    centre - radius + offsetIndex * step;
  let previousScores = new Float64Array(offsetCount);
  let scores = new Float64Array(offsetCount);
  let previousLastLanded = new Float64Array(offsetCount).fill(-Infinity);
  let lastLanded = new Float64Array(offsetCount);
  const byLastLanded = new Int32Array(offsetCount);
  const lastLandedSorted = new Float64Array(offsetCount);
  const bestOfFirst = new Int32Array(offsetCount);
  const changedFrom = new Int32Array(cues.length * offsetCount).fill(-1);

  for (let cueIndex = 0; cueIndex < cues.length; cueIndex++) {
    for (let offsetIndex = 0; offsetIndex < offsetCount; offsetIndex++)
      byLastLanded[offsetIndex] = offsetIndex;
    byLastLanded.sort(
      (first, second) => previousLastLanded[first] - previousLastLanded[second],
    );
    for (let rank = 0; rank < offsetCount; rank++) {
      const offsetIndex = byLastLanded[rank];
      lastLandedSorted[rank] = previousLastLanded[offsetIndex];
      bestOfFirst[rank] =
        rank > 0 &&
        previousScores[bestOfFirst[rank - 1]] >= previousScores[offsetIndex]
          ? bestOfFirst[rank - 1]
          : offsetIndex;
    }

    for (let offsetIndex = 0; offsetIndex < offsetCount; offsetIndex++) {
      const offset = offsetAt(offsetIndex);
      const start = cues[cueIndex].start + offset;
      const gain = reference.scoreCue(cues[cueIndex], offset);
      const allowedCount = findFirstIndexAbove(lastLandedSorted, start);
      const changeFrom = allowedCount > 0 ? bestOfFirst[allowedCount - 1] : -1;
      const changeScore =
        changeFrom === -1
          ? -Infinity
          : previousScores[changeFrom] - (cueIndex === 0 ? 0 : runPenalty);
      let landedBefore: number;
      if (
        changeFrom !== offsetIndex &&
        changeScore > previousScores[offsetIndex]
      ) {
        scores[offsetIndex] = changeScore + gain;
        landedBefore = previousLastLanded[changeFrom];
        changedFrom[cueIndex * offsetCount + offsetIndex] = changeFrom;
      } else {
        scores[offsetIndex] = previousScores[offsetIndex] + gain;
        landedBefore = previousLastLanded[offsetIndex];
      }
      lastLanded[offsetIndex] = gain > 0 ? start : landedBefore;
    }
    [previousScores, scores] = [scores, previousScores];
    [previousLastLanded, lastLanded] = [lastLanded, previousLastLanded];
  }

  let offsetIndex = 0;
  for (let candidate = 1; candidate < offsetCount; candidate++) {
    if (previousScores[candidate] > previousScores[offsetIndex])
      offsetIndex = candidate;
  }
  const offsets = new Array<number>(cues.length);
  for (let cueIndex = cues.length - 1; cueIndex >= 0; cueIndex--) {
    offsets[cueIndex] = offsetAt(offsetIndex);
    const changeFrom = changedFrom[cueIndex * offsetCount + offsetIndex];
    if (changeFrom !== -1) offsetIndex = changeFrom;
  }
  return offsets;
}

function groupIntoRuns(offsets: number[]) {
  const runs: AlignedRun[] = [];
  offsets.forEach((offset, cueIndex) => {
    if (cueIndex === 0 || offset !== offsets[cueIndex - 1])
      runs.push({ fromCue: cueIndex, offset });
  });
  return runs;
}

/**
 * Moves the cues of `target` so they line up with the cues of `reference`: the same episode's
 * subtitles from another source, in any language, timed to the video being watched.
 */
export function alignSubtitles(
  target: Cue[],
  reference: Cue[],
  options: AlignOptions = {},
): Alignment {
  const { maxShift, maxRunShift, step, runPenalty } = {
    ...DEFAULTS,
    ...options,
  };
  const cues = [...target].sort((first, second) => first.start - second.start);
  if (cues.length === 0 || reference.length === 0)
    return { cues, runs: [], overlap: 0 };
  const timing = new ReferenceTiming(reference);

  const scoreAllCues = (offset: number) => timing.scoreCues(cues, offset);
  const rough = findBestOffset(scoreAllCues, 0, maxShift, step * 5);
  const overall = findBestOffset(scoreAllCues, rough, step * 5, step);
  let runs = groupIntoRuns(
    chooseCueOffsets(cues, timing, overall, maxRunShift, step, runPenalty),
  );

  const findRunEnd = (runIndex: number) =>
    runIndex + 1 < runs.length ? runs[runIndex + 1].fromCue : cues.length;
  runs = runs.map((run, runIndex) => ({
    ...run,
    offset: findBestOffset(
      (offset) =>
        timing.scoreCues(cues, offset, run.fromCue, findRunEnd(runIndex)),
      run.offset,
      step,
      FINE_STEP,
    ),
  }));

  // A run with only a cue or two that land is a coincidence, not a cut: it joins the run before.
  const countLandedCues = (run: AlignedRun, runIndex: number) =>
    cues
      .slice(run.fromCue, findRunEnd(runIndex))
      .filter((cue) => timing.scoreCue(cue, run.offset) > 0).length;
  runs = runs.filter(
    (run, runIndex) =>
      runIndex === 0 || countLandedCues(run, runIndex) >= MIN_LANDED_IN_RUN,
  );
  runs = runs.filter(
    (run, runIndex) =>
      runIndex === 0 || run.offset !== runs[runIndex - 1].offset,
  );

  const placed = runs.flatMap((run, runIndex) =>
    cues.slice(run.fromCue, findRunEnd(runIndex)).map((cue) => ({
      cue: { ...cue, start: cue.start + run.offset, end: cue.end + run.offset },
      runIndex,
      score: timing.scoreCue(cue, run.offset),
    })),
  );
  // Where cues from different runs would be on screen at once, one of them belongs to a part of the
  // episode the reference doesn't have, and only landed there by chance: the better fit is kept.
  const kept: typeof placed = [];
  for (const candidate of [...placed].sort(
    (first, second) => second.score - first.score,
  )) {
    const clashes = kept.some(
      ({ cue, runIndex }) =>
        runIndex !== candidate.runIndex &&
        cue.start < candidate.cue.end &&
        candidate.cue.start < cue.end,
    );
    if (!clashes) kept.push(candidate);
  }
  const keptCues = kept
    .map(({ cue }) => cue)
    .sort((first, second) => first.start - second.start);

  let covered = 0;
  let length = 0;
  for (const cue of keptCues) {
    covered += timing.measureOverlap(cue.start, cue.end);
    length += cue.end - cue.start;
  }
  return { cues: keptCues, runs, overlap: length === 0 ? 0 : covered / length };
}
