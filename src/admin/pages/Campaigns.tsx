import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Plus } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { endCampaignNow, listCampaigns, reports } from "@/lib/api/admin";
import { formatDateTime, formatNaira } from "@/lib/format";
import { campaignStatus } from "@domain/campaigns.ts";
import { CampaignPill, errMsg, Money, PageHeader, useToast } from "../ui";

export default function Campaigns() {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const campaigns = useQuery({ queryKey: ["campaigns"], queryFn: listCampaigns });
  const perf = useQuery({ queryKey: ["campaign-report", "all"], queryFn: () => reports.campaigns() });
  const perfFor = (id: string) => perf.data?.find((p) => p.campaign_id === id);

  return (
    <div>
      <PageHeader title="Campaigns" subtitle="Times shown in Africa/Lagos. Status updates automatically." actions={<Link to="/admin/campaigns/new" className="btn-primary"><Plus className="h-4 w-4" /> New campaign</Link>} />
      <ul className="space-y-3">
        {campaigns.data?.map((c) => {
          const st = campaignStatus({ isActive: c.is_active, startsAt: c.starts_at, endsAt: c.ends_at });
          const p = perfFor(c.id);
          return (
            <li key={c.id} className="rounded-card border border-line bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/admin/campaigns/${c.id}`} className="font-medium hover:underline">{c.name}</Link>
                  <p className="text-xs text-muted">
                    {c.discount_type === "percent" ? `${c.discount_value}% off` : `${formatNaira(c.discount_value)} off per unit`} ·{" "}
                    {c.scope === "all" ? "Whole store" : c.scope === "categories" ? `${c.campaign_categories?.length ?? 0} categories` : `${c.campaign_products?.length ?? 0} products`} · priority {c.priority}
                  </p>
                  <p className="text-xs text-muted">{formatDateTime(c.starts_at)} → {formatDateTime(c.ends_at)}</p>
                </div>
                <CampaignPill c={c} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                <span className="text-muted">Orders <strong className="text-ink">{p?.orders ?? 0}</strong></span>
                <span className="text-muted">Revenue <strong className="text-ink"><Money k={Number(p?.revenue ?? 0)} /></strong></span>
                <span className="text-muted">Discount given <strong className="text-ink"><Money k={Number(p?.discount_given ?? 0)} /></strong></span>
                <span className="ml-auto flex gap-2">
                  <button className="btn-ghost h-9 min-h-0 px-3 text-xs" onClick={() => navigate(`/admin/campaigns/new?from=${c.id}`)}><Copy className="h-4 w-4" /> Duplicate</button>
                  {st === "live" && (
                    <button
                      className="btn-outline h-9 min-h-0 px-3 text-xs"
                      onClick={async () => {
                        if (!window.confirm(`End “${c.name}” now? Prices return to normal immediately.`)) return;
                        try {
                          await endCampaignNow(c.id);
                          toast.show("Campaign ended");
                          qc.invalidateQueries({ queryKey: ["campaigns"] });
                        } catch (e) {
                          toast.show(errMsg(e), true);
                        }
                      }}
                    >
                      End now
                    </button>
                  )}
                </span>
              </div>
            </li>
          );
        })}
        {campaigns.data?.length === 0 && <li className="rounded-card border border-line bg-white p-6 text-center text-sm text-muted">No campaigns yet.</li>}
      </ul>
      {toast.node}
    </div>
  );
}
