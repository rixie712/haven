// Reply generation gate. Each new caller prompt starts a new
// generation. An interrupt, or a newer prompt, invalidates older
// generations, so a model reply that was still being written for an
// interrupted utterance is never spoken after the caller moved on.
// Twilio stops Alea's voice itself (interruptible), this gate stops
// the stale text from being sent in the first place.

export class ReplyGate {
  private generation = 0;

  /** Start handling a new prompt. Returns its generation number. */
  begin(): number {
    return ++this.generation;
  }

  /** Caller interrupted. Any reply still being written is stale. */
  interrupt(): void {
    this.generation++;
  }

  /** True only while no interrupt or newer prompt has happened. */
  isCurrent(generation: number): boolean {
    return generation === this.generation;
  }
}
