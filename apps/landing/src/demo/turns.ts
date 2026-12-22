/** Lets one demo play at a time: the one with the most of itself on screen. */
export type Player = {
  host: HTMLElement;
  /** True while the demo has something to play and enough of it is in view. */
  wants: () => boolean;
  hold: (held: boolean) => void;
};

const players = new Set<Player>();

function visiblePixels(host: HTMLElement): number {
  const { top, bottom } = host.getBoundingClientRect();
  return Math.max(0, Math.min(bottom, innerHeight) - Math.max(top, 0));
}

/** Gives the turn to the most visible demo that wants it and holds the others. */
export function settleTurns(): void {
  let best: Player | undefined;
  for (const player of players) {
    if (!player.wants()) continue;
    if (!best || visiblePixels(player.host) > visiblePixels(best.host)) best = player;
  }
  for (const player of players) player.hold(player !== best);
}

/** Adds a demo. Returns the function that removes it. */
export function takeTurns(player: Player): () => void {
  players.add(player);
  return () => {
    players.delete(player);
    settleTurns();
  };
}
