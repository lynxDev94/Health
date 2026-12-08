// The shadowboxing combo library. Moves are typed, so a typo doesn't compile; the
// coach (Phase 4) will build sessions from this same list.
import type { Combo, Focus, Level, Move } from "./types";

function combo(moves: readonly Move[], level: Level, focus: Focus): Combo {
  return { id: moves.join("-"), moves, level, focus };
}

export const COMBOS: readonly Combo[] = [
  // Beginner: jab and cross, a first hook, one defensive move, simple body shots.
  combo(["1"], "beginner", "speed"),
  combo(["1", "1"], "beginner", "speed"),
  combo(["1", "2"], "beginner", "speed"),
  combo(["1", "1", "2"], "beginner", "speed"),
  combo(["1", "2", "1"], "beginner", "speed"),
  combo(["1", "step back"], "beginner", "footwork"),
  combo(["step in", "1", "2"], "beginner", "footwork"),
  combo(["1", "2", "step back"], "beginner", "footwork"),
  combo(["slip", "2"], "beginner", "defense"),
  combo(["1", "2", "slip"], "beginner", "defense"),
  combo(["1", "slip", "2"], "beginner", "defense"),
  combo(["pull", "2"], "beginner", "defense"),
  combo(["b1", "1"], "beginner", "body"),
  combo(["b1", "2"], "beginner", "body"),
  combo(["1", "b2"], "beginner", "body"),
  combo(["1", "2", "3"], "beginner", "power"),
  combo(["2", "3", "2"], "beginner", "power"),
  combo(["3", "2"], "beginner", "power"),

  // Intermediate: four-punch combos, uppercuts, rolls and counters, level changes.
  combo(["1", "2", "3", "2"], "intermediate", "power"),
  combo(["1", "6", "3", "2"], "intermediate", "power"),
  combo(["5", "2"], "intermediate", "power"),
  combo(["1", "2", "5", "2"], "intermediate", "power"),
  combo(["1", "2", "b3"], "intermediate", "body"),
  combo(["1", "2", "b3", "3"], "intermediate", "body"),
  combo(["b3", "3"], "intermediate", "body"),
  combo(["2", "b3", "3"], "intermediate", "body"),
  combo(["slip", "slip", "2"], "intermediate", "defense"),
  combo(["slip", "2", "3"], "intermediate", "defense"),
  combo(["roll", "3", "2"], "intermediate", "defense"),
  combo(["1", "2", "roll"], "intermediate", "defense"),
  combo(["3", "2", "roll"], "intermediate", "defense"),
  combo(["pull", "2", "3"], "intermediate", "defense"),
  combo(["1", "1", "2", "step back"], "intermediate", "footwork"),
  combo(["1", "2", "pivot"], "intermediate", "footwork"),
  combo(["step in", "1", "b2", "3"], "intermediate", "footwork"),
  combo(["2", "3", "2", "step back"], "intermediate", "footwork"),
  combo(["1", "2", "1", "2"], "intermediate", "speed"),
  combo(["1", "1", "2", "3"], "intermediate", "speed"),

  // Advanced: five moves, defense inside the combo, up-and-down hooks.
  combo(["1", "2", "b3", "3", "2"], "advanced", "body"),
  combo(["2", "b3", "3", "2"], "advanced", "body"),
  combo(["3", "b3", "3"], "advanced", "body"),
  combo(["5", "4", "3"], "advanced", "power"),
  combo(["6", "3", "2"], "advanced", "power"),
  combo(["1", "2", "5", "2", "3"], "advanced", "power"),
  combo(["1", "6", "3", "2", "roll"], "advanced", "defense"),
  combo(["slip", "2", "3", "roll", "3"], "advanced", "defense"),
  combo(["pull", "2", "3", "2"], "advanced", "defense"),
  combo(["slip", "2", "b3", "3"], "advanced", "defense"),
  combo(["1", "2", "3", "2", "pivot"], "advanced", "footwork"),
  combo(["step in", "b1", "1", "2", "3"], "advanced", "footwork"),
  combo(["1", "1", "2", "3", "2"], "advanced", "speed"),
  combo(["1", "2", "1", "2", "3"], "advanced", "speed"),
];
