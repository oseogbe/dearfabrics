import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { PageSpinner } from "@/components/brand/Brand";
import { CampaignBanner } from "@/components/campaign/CampaignBanner";
import { ProductGrid, ProductGridSkeleton } from "@/components/product/ProductCard";
import { EmptyState } from "@/components/ui/bits";
import { getLiveCampaign } from "@/lib/api/campaigns";
import { useProducts } from "@/lib/queries";
import { Seo } from "@/lib/seo";

/** Auto-generated campaign landing page: lists every product the live campaign currently prices. */
export default function Sale() {
  const { slug = "" } = useParams();
  const campaign = useQuery({ queryKey: ["campaign", slug], queryFn: () => getLiveCampaign(slug) });
  const products = useProducts({ campaignSlug: slug, limit: 120, sort: "popular" });

  if (campaign.isLoading) return <PageSpinner />;
  const c = campaign.data;
  if (!c) {
    return (
      <div className="container-site py-16">
        <Seo title="Sale ended" noindex />
        <EmptyState title="This sale has ended" action={<Link to="/shop" className="btn-primary">Shop all fabrics</Link>}>
          Keep an eye on our Instagram and newsletter for the next one.
        </EmptyState>
      </div>
    );
  }

  return (
    <>
      <Seo title={c.headline ?? c.name} description={c.description ?? `${c.name} at Dear Fabrics.`} image={c.banner_image_url} path={`/sale/${c.slug}`} />
      <div className="container-site space-y-12 py-8 sm:py-12">
        <CampaignBanner campaign={c} headingLevel={1} />
        <section>
          <h2 className="mb-6 text-3xl font-medium">In this sale</h2>
          {products.data ? (
            products.data.items.length ? (
              <ProductGrid products={products.data.items} priorityCount={4} />
            ) : (
              <EmptyState title="Nothing here yet" />
            )
          ) : (
            <ProductGridSkeleton />
          )}
        </section>
      </div>
    </>
  );
}
