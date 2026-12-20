import { evaluate } from "../lib/evaluation";
evaluate(process.argv.includes("--baseline")).then((r) =>
  console.log(
    JSON.stringify(
      { ...r, rows: r.rows.filter((x) => x.expected !== x.prediction) },
      null,
      2,
    ),
  ),
);
