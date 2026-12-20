import { Verdict } from "./types";
export type Sample = {
  id: string;
  category: string;
  left: string;
  right: string;
  expected: Verdict;
  citation?: string;
};
export const dataset: Sample[] = [];
const clash = "Contradiction",
  same = "Consistent",
  unknown = "Insufficient information",
  other = "Unrelated claims";
const names = [
  "Pallet",
  "Container",
  "Truck",
  "Cart",
  "Crate",
  "Van",
  "Storage bin",
  "Trailer",
  "Freight car",
  "Trolley",
  "Carrier",
  "Locker",
];
const places = [
  "Dock",
  "Gate",
  "Bay",
  "Pier",
  "Warehouse",
  "Terminal",
  "Yard",
  "Hall",
  "Room",
  "Depot",
  "Level",
  "Station",
];
const states = [
  ["intact", "broken"],
  ["approved", "denied"],
  ["working", "inoperative"],
  ["engaged", "disengaged"],
  ["active", "inactive"],
  ["present", "absent"],
  ["open", "shut"],
  ["enabled", "disabled"],
  ["successful", "failed"],
  ["locked", "unlocked"],
  ["operational", "stopped"],
  ["damaged", "undamaged"],
];
const paraphrases = [
  ["intact", "undamaged"],
  ["closed", "shut"],
  ["operational", "working"],
  ["on", "running"],
  ["off", "inactive"],
  ["absent", "missing"],
  ["engaged", "enabled"],
  ["approved", "passed"],
  ["functional", "operational"],
  ["open", "opened"],
  ["active", "operating"],
  ["broken", "damaged"],
];
for (let i = 0; i < 12; i++) {
  const name = names[i] + " " + String.fromCharCode(65 + i),
    k = i + 1,
    n = [12, 40, 63, 201, 95, 500, 130, 75, 24, 101, 50, 10][i];
  function add(
    category: string,
    left: string,
    right: string,
    expected: Verdict,
    citation?: string,
  ) {
    dataset.push({
      id: category + "-" + k,
      category,
      left,
      right,
      expected,
      citation,
    });
  }
  add(
    "Numbers",
    name + " contained " + n + " crates.",
    name + " held " + (n + 3 * k) + " crates.",
    clash,
  );
  add(
    "Dates",
    name + " arrived on May " + k + ", 2025.",
    name + " arrived on 2025-05-" + String(k + 12).padStart(2, "0") + ".",
    clash,
  );
  add(
    "Semantics",
    name + " was " + states[i][0] + ".",
    name + " was " + states[i][1] + ".",
    clash,
  );
  add(
    "Location",
    name + " was at " + places[i] + " " + n + ".",
    name + " was in " + places[i] + " " + (n + 1) + ".",
    clash,
  );
  add(
    "Paraphrase",
    name + " was " + paraphrases[i][0] + ".",
    "The " + name + " was " + paraphrases[i][1] + ".",
    same,
  );
  add(
    "Estimates",
    name + " held about " + n * 10 + " units.",
    name + " held " + (n * 10 + (k % 4)) + " units.",
    same,
  );
  add(
    "Negation",
    name + " was " + states[i][0] + ".",
    name + " was not " + states[i][0] + ".",
    clash,
  );
  add(
    "Separate events",
    name + " contained " + n + " items on May 1, 2025.",
    name + " contained " + (n + 1) + " items on May 2, 2025.",
    other,
  );
  add(
    "Missing",
    name + " contained " + n + " crates.",
    name + " count unavailable.",
    unknown,
  );
  add(
    "Ambiguous",
    "It held " + n + " items.",
    "It held " + (n + k) + " items.",
    unknown,
  );
  add(
    "Units",
    name + " weighed " + n + " kg.",
    name + " weighed " + n * 1000 + " grams.",
    same,
  );
  add(
    "Invalid citation",
    name + " was at Gate " + n + ".",
    name + " was at Gate " + k + ".",
    unknown,
    name + " was at Gate 999.",
  );
}
const extra: [string, string, string, Verdict][] = [
  [
    "Estimates",
    "Truck A contained approximately 100 boxes.",
    "Truck A held 135 boxes.",
    "Possible contradiction",
  ],
  ["Semantics", "Pump A was out of service.", "Pump A was running.", clash],
  ["Paraphrase", "The gate was ajar.", "The gate was open.", same],
  [
    "Order",
    "Loading occurred before inspection.",
    "Loading occurred after inspection.",
    clash,
  ],
  [
    "Dates",
    "Shipping occurred on May 10, 2025 to May 15, 2025.",
    "Shipping occurred on May 12, 2025.",
    same,
  ],
  [
    "Ambiguous",
    "The incident occurred yesterday.",
    "The incident occurred on May 10, 2025.",
    unknown,
  ],
  ["Units", "The repair cost was $400.", "The repair cost was €450.", unknown],
  [
    "Numbers",
    "Batch A contained 8-12 units.",
    "Batch A contained 10 units.",
    same,
  ],
  ["Location", "The cab was in Paris.", "The cab was in London.", clash],
  ["Negation", "The alarm was not active.", "The alarm was inactive.", same],
  [
    "Order",
    "Reboot occurred after shutdown.",
    "Reboot occurred after shutdown.",
    same,
  ],
  [
    "Separate events",
    "Van A arrived at 10:00.",
    "Van B arrived at 12:00.",
    other,
  ],
];
for (const [category, left, right, expected] of extra)
  dataset.push({
    id: "extra-" + dataset.length,
    category,
    left,
    right,
    expected,
  });
