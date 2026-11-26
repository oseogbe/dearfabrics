import { Helmet } from "react-helmet-async";
import { siteUrl } from "./config";

interface SeoProps {
  title?: string;
  description?: string;
  image?: string | null;
  path?: string;
  noindex?: boolean;
  type?: "website" | "product";
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

const DEFAULT_DESC =
  "Premium lace, Ankara, chiffon, linen and men's fabrics, cut to your yardage and delivered across Nigeria.";

export const absoluteUrl = (path: string) => (path.startsWith("http") ? path : `${siteUrl}${path.startsWith("/") ? "" : "/"}${path}`);

export function Seo({ title, description = DEFAULT_DESC, image, path, noindex, type = "website", jsonLd }: SeoProps) {
  const fullTitle = title ? `${title} · Dear Fabrics` : "Dear Fabrics · Lace, Ankara, Chiffon, Linen & Men's Fabrics";
  const img = absoluteUrl(image ?? "/images/og/dear-fabrics-og.jpg");
  return (
    <Helmet prioritizeSeoTags>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {path && <link rel="canonical" href={absoluteUrl(path)} />}
      {noindex && <meta name="robots" content="noindex, nofollow" />}
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content={type} />
      <meta property="og:image" content={img} />
      {path && <meta property="og:url" content={absoluteUrl(path)} />}
      <meta name="twitter:card" content="summary_large_image" />
      {jsonLd && <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>}
    </Helmet>
  );
}
