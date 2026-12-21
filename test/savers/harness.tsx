/**
 * PF2 screen harness: the real SaversWorkspaceProvider over MSW (fixtures from docs/savers/contracts/fixtures).
 * Each test file mocks `next/navigation` with `@/test/savers/navMock`.
 */
import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import activation from "@/docs/savers/contracts/fixtures/business/activation.json";
import siteSettings from "@/docs/savers/contracts/fixtures/business/site-settings.json";
import paymentMethod from "@/docs/savers/contracts/fixtures/business/business-payment-method.json";
import taxonomy from "@/docs/savers/contracts/fixtures/business/taxonomy.json";
import { SaversWorkspaceProvider } from "@/components/savers/SaversWorkspace";
import { API, server } from "@/test/msw/server";

export const ACTIVE = activation.response200Active;
export const SETTINGS = siteSettings.response200;

/** A svforb error body (CONTRACT §I). */
export function apiError(status: number, code: string, details: Record<string, unknown> = {}) {
  return HttpResponse.json({ statusCode: status, code, message: code, details }, { status });
}

/** Activation (two sites: Melbourne 1, Sydney 2), site settings, taxonomy and the saved backup card. */
export function installDefaultHandlers() {
  server.use(
    http.get(`${API}/savers/activation`, () => HttpResponse.json(ACTIVE)),
    http.get(`${API}/savers/sites/:siteId/settings`, ({ params }) =>
      HttpResponse.json({ ...SETTINGS, siteId: Number(params.siteId) }),
    ),
    http.get(`${API}/savers/taxonomy`, () => HttpResponse.json(taxonomy.response200)),
    http.get(`${API}/savers/business-payment-method`, () => HttpResponse.json(paymentMethod.response200)),
  );
}

export type RenderSaversOptions = {
  allowedSiteIds?: number[] | null;
  headOffice?: boolean;
  /** PF1 dashboard workspaces. */
  basePath?: string;
  multiSite?: boolean;
  enterprise?: boolean;
  workflows?: boolean;
};

export function renderSavers(ui: ReactElement, options: RenderSaversOptions = {}) {
  installDefaultHandlers();
  return render(
    <SaversWorkspaceProvider
      basePath={options.basePath ?? "/business/savers"}
      orgId={1}
      orgName="Savers QA"
      headOffice={options.headOffice ?? true}
      allowedSiteIds={options.allowedSiteIds ?? null}
      multiSite={options.multiSite}
      enterprise={options.enterprise}
      workflows={options.workflows}
    >
      {ui}
    </SaversWorkspaceProvider>,
  );
}
