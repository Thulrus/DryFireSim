// Rules and timing for scored stages. No screen, sound or three.js here, so it can be unit tested.
//
// A stage's `course` can set:
//   order     'any', or a list of target ids to engage in turn (ids may repeat). Default: every target in turn.
//   need      hits needed on each target (default 1)
//   advance   'hit' (default) or 'shot': move on after every shot, hit or miss
//   shots     the round ends after this many shots
//   missEnds  the round ends at the first miss
//   par       time limit in seconds (0 or absent: none)
//   delay     [min, max] seconds of random wait before the start beep
//   reps      repeat the round this many times, with a new beep each time
//   best      what counts as a personal best: 'time', 'points' or 'hits'

const LATE_GRACE_MS = 300; // microphone shots arrive a little after they happen

export class Course {
  constructor(stage, rand = Math.random) {
    this.spec = stage.course;
    this.ids = stage.targets.map(t => t.id);
    this.rand = rand;
    this.phase = 'idle'; // idle | standby | running | done
    this.rounds = [];
    this.hits = this.shots = this.points = 0;
  }

  start(now, leadMs = 0) {
    this.rounds = [];
    this.hits = this.shots = this.points = 0;
    this.beginRound(now, leadMs);
  }

  beginRound(now, leadMs) {
    const [a, b] = this.spec.delay || [2, 2];
    this.goAt = now + leadMs + (a + (b - a) * this.rand()) * 1000;
    this.phase = 'standby';
    this.idx = 0;
    this.onCurrent = 0;
    this.roundShots = 0;
    this.roundHits = 0;
    this.sequence = this.spec.order === 'any' ? null : this.spec.order || this.ids;
    this.left = new Map(this.ids.map(id => [id, this.spec.need || 1]));
  }

  get active() { return this.phase === 'standby' || this.phase === 'running'; }
  /** The target to shoot now, or null when any order is allowed. */
  get targetId() { return this.active && this.sequence ? this.sequence[this.idx] ?? null : null; }
  needs(id) { return this.sequence ? id === this.targetId : (this.left.get(id) || 0) > 0; }
  elapsedSec(now) { return Math.max(0, (now - this.goAt) / 1000); }

  /** Call every frame. Returns null, 'go', 'next' (time ran out, another round follows) or 'done'. */
  tick(now) {
    if (this.phase === 'standby' && now >= this.goAt) { this.phase = 'running'; return 'go'; }
    if (this.phase === 'running' && this.spec.par && now >= this.goAt + this.spec.par * 1000 + LATE_GRACE_MS) {
      return this.endRound(now, this.spec.par, false);
    }
    return null;
  }

  /**
   * Score a shot fired at `at`. Returns {kind, ended}: kind is 'idle', 'early', 'late', 'miss', 'wrong',
   * 'repeat' or 'hit', and ended is null, 'next' or 'done'.
   */
  shot(at, { targetId = null, hit = false, points = 0 } = {}, now = at) {
    if (!this.active) return { kind: 'idle', ended: null };
    if (at < this.goAt) return { kind: 'early', ended: null };
    this.phase = 'running';
    const sec = this.elapsedSec(at);
    if (this.spec.par && sec > this.spec.par) return { kind: 'late', ended: this.endRound(now, this.spec.par, false) };

    this.shots++;
    this.roundShots++;
    let kind = 'miss';
    if (hit) kind = this.needs(targetId) ? 'hit' : this.sequence ? 'wrong' : 'repeat';
    if (kind === 'hit') {
      this.hits++;
      this.roundHits++;
      this.points += points;
    }

    if (!this.sequence) {
      if (kind === 'hit') this.left.set(targetId, this.left.get(targetId) - 1);
    } else if (this.spec.advance === 'shot') {
      this.idx++;
    } else if (kind === 'hit' && ++this.onCurrent >= (this.spec.need || 1)) {
      this.idx++;
      this.onCurrent = 0;
    }

    const complete = this.sequence ? this.idx >= this.sequence.length : [...this.left.values()].every(n => n <= 0);
    const missedOut = this.spec.missEnds && kind !== 'hit';
    const outOfShots = this.spec.shots && this.roundShots >= this.spec.shots;
    if (!complete && !missedOut && !outOfShots) return { kind, ended: null };
    const cleared = !missedOut && (complete && this.spec.advance !== 'shot' || this.roundHits === this.roundShots);
    return { kind, ended: this.endRound(now, sec, cleared) };
  }

  endRound(now, sec, cleared) {
    this.rounds.push({ sec, cleared });
    if (this.rounds.length < (this.spec.reps || 1)) {
      this.beginRound(now, 0);
      return 'next';
    }
    this.phase = 'done';
    return 'done';
  }

  stop() { this.phase = 'idle'; }

  summary() {
    const good = this.rounds.filter(r => r.cleared);
    return {
      cleared: good.length === this.rounds.length,
      // Repeated rounds report the average time of the successful ones.
      sec: good.length ? good.reduce((s, r) => s + r.sec, 0) / good.length : this.rounds.at(-1)?.sec ?? 0,
      good: good.length,
      rounds: this.rounds.length,
      hits: this.hits,
      shots: this.shots,
      points: this.points,
    };
  }

  /** True if `sum` beats `old`, an earlier summary or null. Time only counts when every round was cleared. */
  static beats(kind, sum, old) {
    if (kind === 'time') return sum.cleared && (!old || sum.sec < old.sec);
    return sum[kind] > (old?.[kind] ?? 0);
  }
}
