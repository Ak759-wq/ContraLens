# ContraLens demo · two minutes

1. **Set the scene.** Open the warehouse illustration. Select Case file 01 to reveal the two passages. The receiving log reports 120 crates and the warehouse statement reports 96. Choose Review in workspace.
2. **Trace the difference.** Open the receiving log citation. Verify the paragraph and highlighted quantity. Close the source, inspect the normalized intervals, add a note asking for the signed manifest, then request clarification.
3. **Check the context.** Open Claim Matrix to compare the documents. A dash indicates missing coverage. In Contradictions, select the consistent time comparison. Both clock formats refer to 20:30. Open the graph for the quantity finding and inspect its source documents.
4. **Change the evidence.** Under Evidence, edit Warehouse statement. Replace 96 crates with 120 crates and save. Run analysis again. The exact 120 versus 96 comparison disappears. The stock ledger's approximate 100 still merits review. Prior decisions on superseded findings appear in Reports.
5. **Close the loop.** Export JSON and PDF. Run Engine Evaluation and inspect failures. Explain that synthetic examples test specific behaviors. Investigators must verify every finding and no conflict proves wrongdoing.

To reset, choose Cases and load a fresh Inventory demo. Try Insurance or Inspection to show conflicting dates and unit conversions.

## Judge pitch

ContraLens turns an inconsistency into a checkable question. Every extracted fact has an exact source span. A rule engine checks units, event context, estimates and negation even with the network model disabled. The same count difference can be a definite conflict at one timestamp, a possible conflict without a timestamp, or separate observations on different days. OpenRouter can enrich extraction and review language. Investigators retain the decision and its history. The evaluation exposes disagreements, including cases where the old labels assumed too much.

## Independent verification

Create a fresh case and save each of the following as a separate manual statement.

- “Vessel L held 12 barrels on April 2, 2026 at 14:00.”
- “Vessel L held 17 barrels on April 2, 2026 at 2:00 PM.”

Expect one quantity conflict. Confirm it with a note. Refresh and inspect the decision, matrix, timeline, graph and report. Undo, request clarification and export PDF and JSON. Move the second observation to the following day. The old comparison should disappear and its review should remain in the superseded history. Remove both timestamps to see a provisional conflict. Open a private window to check isolation. Run Engine Evaluation with model comparison switched off, and compare the separate challenge and regression results.
