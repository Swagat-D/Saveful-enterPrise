/** PF1 Make Food Count: Savers line (S11b, api/S11.md): read as an optional field, its own panel. */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { normalizeInsights } from "@/lib/mfc/service";
import { SaversMfcPanel } from "@/components/savers/SaversMfcPanel";
import { saversCopy } from "@/lib/savers/copy";

const BLOCK = {
  foodSavedKg: 5.25,
  soldToCustomersKg: 4,
  donatedKg: 1.25,
  discardedKg: 0.5,
  withdrawnToRetailKg: 0,
  otherKg: 0,
  noShowUnits: 1,
  unknownWeightUnits: 3,
  weightBasis: "ESTIMATED",
  byPathway: [{ pathway: "SOLD_TO_CONSUMER", units: 11, kg: 4 }],
  bySite: [
    { siteId: 12, siteName: "South Yarra", kg: 5.25 },
    { siteId: 13, siteName: "Richmond", kg: 0 },
  ],
};

describe("MFC savers block", () => {
  it("is null when absent or null, and never changes the MFC figures", () => {
    expect(normalizeInsights({ overview: { recordedKg: 10 } }).savers).toBeNull();
    expect(normalizeInsights({ overview: { recordedKg: 10 }, savers: null }).savers).toBeNull();
    const withBlock = normalizeInsights({ overview: { recordedKg: 10, recoveredKg: 2 }, savers: BLOCK });
    expect(withBlock.overview.recordedKg).toBe(10);
    expect(withBlock.overview.recoveredKg).toBe(2);
    expect(withBlock.savers).toMatchObject({ foodSavedKg: 5.25, noShowUnits: 1, unknownWeightUnits: 3 });
    expect(withBlock.savers?.bySite).toHaveLength(2);
  });

  it("renders the panel with estimates, unknown-weight note, no-show count and sites", () => {
    render(<SaversMfcPanel savers={normalizeInsights({ savers: BLOCK }).savers!} />);
    expect(screen.getByText(saversCopy.mfc.label)).toBeInTheDocument();
    expect(screen.getByTestId("savers-food-saved")).toHaveTextContent("about 5.25 kg");
    expect(screen.getByText(saversCopy.mfc.unknownWeight(3))).toBeInTheDocument();
    expect(screen.getByText(saversCopy.mfc.noShows)).toBeInTheDocument();
    expect(screen.getByText("Richmond")).toBeInTheDocument();
  });
});
