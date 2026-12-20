export const demos = [
  {
    name: "Warehouse inventory discrepancy",
    category: "Inventory",
    description:
      "Reconcile the arrival of shipment K17 at North Pier with stock and receiving records.",
    site: "North Pier",
    docs: [
      [
        "Receiving log",
        "Shipment K17 arrived on May 14, 2025 at 20:30.\nShipment K17 contained 120 crates on May 14, 2025 at 20:30.\nShipment K17 was at Dock 4 on May 14, 2025 at 20:30.\nThe seal was intact on May 14, 2025 at 20:30.",
      ],
      [
        "Warehouse statement",
        "Shipment K17 arrived on May 14, 2025 at 8:30 PM.\nShipment K17 contained 96 crates on May 14, 2025 at 20:30.\nShipment K17 was at Dock 7 on May 14, 2025 at 20:30.\nThe seal was broken on May 14, 2025 at 20:30.",
      ],
      [
        "Stock ledger",
        "Shipment K17 contained about 100 crates on May 14, 2025 at 20:30.\nThe seal was intact on May 14, 2025 at 20:30.\nThe audit occurred on May 15, 2025.",
      ],
      [
        "Dispatch record",
        "Shipment K17 contained 120 crates on May 14, 2025 at 20:30.\nDispatch occurred on May 13, 2025.\nLoading occurred before inspection.",
      ],
      [
        "Inspection notes",
        "Loading occurred after inspection.\nThe vehicle was blue.\nThe audit occurred on May 15, 2025.",
      ],
    ],
  },
  {
    name: "Insurance claim inconsistency",
    category: "Insurance",
    site: "Belmont Avenue",
    description:
      "Compare a collision report with the repair estimate and policyholder statement.",
    docs: [
      [
        "Claim form",
        "The vehicle was blue.\nThe collision occurred on June 3, 2025 at 18:15.\nThe repair cost was $4,200.\nThe vehicle was at Belmont Avenue.",
      ],
      [
        "Survey report",
        "The vehicle was black.\nThe collision occurred on June 4, 2025 at 6:15 PM.\nThe repair cost was $3,850.\nThe vehicle was at Belmont Avenue.",
      ],
      [
        "Garage invoice",
        "The repair cost was $3,850.\nThe vehicle was blue.\nRepairs started on June 6, 2025.",
      ],
    ],
  },
  {
    name: "Equipment inspection reports",
    category: "Inspection",
    site: "East Rail Yard",
    description:
      "Verify equipment condition, measured load and the order of inspection tasks.",
    docs: [
      [
        "Maintenance sheet",
        "Crane B lifted 2000 kg during the load test.\nThe safety lock was engaged during the load test.\nTesting occurred before calibration.\nInspection occurred on July 12, 2025.",
      ],
      [
        "Inspection report",
        "Crane B lifted 1.5 tonnes during the load test.\nThe safety lock was disengaged during the load test.\nTesting occurred after calibration.\nInspection occurred on July 12, 2025.",
      ],
      [
        "Operator statement",
        "Crane B lifted 2 tonnes during the load test.\nThe safety lock was engaged during the load test.\nCalibration occurred on July 11, 2025.",
      ],
    ],
  },
];
