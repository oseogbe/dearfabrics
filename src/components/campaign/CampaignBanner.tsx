import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { RayLines } from "../brand/Brand";
import { Countdown } from "../ui/bits";
import type { Campaign } from "@/lib/types";

/** Campaign banner: 16:9 on desktop, 4:5 crop on mobile, with countdown. */
export function CampaignBanner({ campaign: c, headingLevel = 2 }: { campaign: Campaign; headingLevel?: 1 | 2 }) {
  const H = headingLevel === 1 ? "h1" : "h2";
  const link = c.cta_link || `/sale/${c.slug}`;
  return (
    <section className="relative overflow-hidden rounded-xl2 bg-ink text-white" aria-label={`Sale: ${c.name}`}>
      {c.banner_image_url && (
        <picture>
          {c.banner_mobile_image_url && <source media="(max-width: 767px)" srcSet={c.banner_mobile_image_url} />}
          <img src={c.banner_image_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" loading="lazy" decoding="async" />
        </picture>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/10 md:bg-gradient-to-r" aria-hidden />
      <RayLines className="absolute -bottom-6 right-0 h-48 w-96 text-amber/50" />
      <div className="relative flex aspect-[4/5] flex-col justify-end gap-4 p-6 sm:p-10 md:aspect-[16/7] md:max-w-[60%] md:justify-center">
        <p className="eyebrow !text-amber">Limited time</p>
        <H className="text-3xl font-medium leading-tight sm:text-5xl">{c.headline || c.name}</H>
        {c.description && <p className="max-w-md font-desc text-lg italic text-white/85">{c.description}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <Countdown endsAt={c.ends_at} />
        </div>
        <div>
          <Link to={link} className="btn-amber">
            {c.cta_label || "Shop the sale"} <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
