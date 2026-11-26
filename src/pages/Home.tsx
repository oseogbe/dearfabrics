import { ArrowRight, MessageCircle } from "lucide-react";
import { InstagramIcon as Instagram } from "@/components/brand/SocialIcons";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { RayLines } from "@/components/brand/Brand";
import { useMemo } from "react";
import { FabricShowcase, FabricShowcaseSkeleton } from "@/components/home/FabricShowcase";
import { HeroCarousel, heroSrcSets, type HeroSlide } from "@/components/home/HeroCarousel";
import { CampaignBanner } from "@/components/campaign/CampaignBanner";
import { ProductGrid, ProductGridSkeleton } from "@/components/product/ProductCard";
import { Img } from "@/components/ui/Img";
import { SectionTitle } from "@/components/ui/bits";
import { whatsappLink } from "@/lib/format";
import { useCategories, useLiveCampaigns, useProducts, useSettings } from "@/lib/queries";
import { Seo } from "@/lib/seo";

/** Home hero slides. Images: public/images/hero/slides/<id>-{21x9,4x3}-<w>.webp (see IMAGES.md). */
const HERO_SLIDES: HeroSlide[] = [
  {
    id: "lace",
    kicker: "…fabrics, for every moment",
    lines: ["Cut to your length.", "Made to be remembered."],
    sentence: "Lace, Ankara, chiffon, linen and men's fabrics, chosen for colour, drape and texture, and delivered across Nigeria.",
    cta: { label: "Shop fabrics", to: "/shop" },
    secondary: { label: "Shop lace", to: "/shop/lace" },
    alt: "A woman in a champagne-gold beaded lace gown with a sheer crystal-studded train",
  },
  {
    id: "aso-ebi",
    kicker: "Aso-ebi, made easy",
    lines: ["One fabric.", "The whole celebration."],
    sentence: "Matching lace and aso-oke by the yard for engagements, weddings and every family occasion.",
    cta: { label: "Shop lace", to: "/shop/lace" },
    alt: "A couple in matching sage-green lace, agbada and aso-oke gele",
  },
  {
    id: "mens",
    kicker: "Men's fabrics",
    lines: ["Tailored for", "the big day."],
    sentence: "Cashmere-wool blends, shadda brocade, senator and atiku cotton, in the colours your tailor asks for.",
    cta: { label: "Shop men's fabrics", to: "/shop/mens-fabrics" },
    alt: "A man seated in a chocolate-brown agbada with an embroidered chest panel",
  },
  {
    id: "ankara",
    kicker: "Ankara",
    lines: ["Bold prints.", "Brighter moments."],
    sentence: "Wax prints in amber, indigo, terracotta and emerald, sold by the yard and ready for your tailor.",
    cta: { label: "Shop Ankara", to: "/shop/ankara" },
    alt: "A woman walking in a bold geometric Ankara dress with bell sleeves and a matching head wrap",
  },
  {
    id: "chiffon",
    kicker: "Chiffon & silk",
    lines: ["Light enough", "to move with you."],
    sentence: "Flowing chiffon for kaftans, boubous and wrap dresses that catch the breeze.",
    cta: { label: "Shop chiffon", to: "/shop/chiffon" },
    alt: "A woman seated in a draped saffron tie-dye silk kaftan",
  },
];

export default function Home() {
  const campaigns = useLiveCampaigns();
  const categories = useCategories();
  const newest = useProducts({ sort: "newest", limit: 8 });
  const popular = useProducts({ sort: "popular", limit: 4 });
  const settings = useSettings().data;
  const featuredCampaign = campaigns.data?.[0];
  // The live campaign takes slide 1's secondary button.
  const slides = useMemo(
    () =>
      featuredCampaign
        ? [{ ...HERO_SLIDES[0], secondary: { label: featuredCampaign.name, to: `/sale/${featuredCampaign.slug}` } }, ...HERO_SLIDES.slice(1)]
        : HERO_SLIDES,
    [featuredCampaign],
  );
  const hero = heroSrcSets(HERO_SLIDES[0].id);
  const wa = whatsappLink(settings?.whatsapp_number, "Hello Dear Fabrics! I'd like help choosing a fabric.");

  return (
    <>
      <Seo path="/" />
      <Helmet>
        <link rel="preload" as="image" media="(max-width: 767px)" imageSrcSet={hero.mobile} imageSizes="100vw" />
        <link rel="preload" as="image" media="(min-width: 768px)" imageSrcSet={hero.desktop} imageSizes="100vw" />
      </Helmet>

      <HeroCarousel slides={slides} />

      {featuredCampaign && (
        <div className="container-site mt-10 sm:mt-14">
          <CampaignBanner campaign={featuredCampaign} />
        </div>
      )}

      {/* SHOP BY FABRIC: tabbed showcase */}
      <section className="container-site mt-16 sm:mt-24">
        <SectionTitle eyebrow="Shop by fabric" title="Find your fabric" center />
        {categories.data ? <FabricShowcase categories={categories.data} /> : <FabricShowcaseSkeleton />}
      </section>

      {/* NEW ARRIVALS */}
      <section className="container-site mt-16 sm:mt-24">
        <SectionTitle eyebrow="Just landed" title="New arrivals" action={<Link to="/shop?sort=newest" className="btn-ghost text-sm">View all <ArrowRight className="h-4 w-4" /></Link>} />
        {newest.data ? <ProductGrid products={newest.data.items} /> : <ProductGridSkeleton count={8} />}
      </section>

      {/* BESTSELLERS */}
      <section className="mt-16 bg-cream py-16 sm:mt-24 sm:py-20">
        <div className="container-site">
          <SectionTitle eyebrow="Customer favourites" title="Bestsellers" action={<Link to="/shop?sort=popular" className="btn-ghost text-sm">View all <ArrowRight className="h-4 w-4" /></Link>} />
          {popular.data ? <ProductGrid products={popular.data.items} /> : <ProductGridSkeleton count={4} />}
        </div>
      </section>

      {/* BRAND STORY */}
      <section className="container-site mt-16 grid items-center gap-10 sm:mt-24 md:grid-cols-2 lg:gap-20">
        {/* Collage: main photo, lace close-up over its bottom-right corner, gold badge top right.
            Sized in % of the collage so phones get the same layout, smaller. */}
        <div className="relative pb-[10%]">
          <Img
            src="/images/about/brand-story-4x5-800.webp"
            alt="Hands measuring a length of ivory lace on a tailor's table"
            ratio="7/9"
            wrapperClassName="w-[77%] rounded-xl2"
            sizes="(min-width: 768px) 35vw, 77vw"
          />
          <Img
            src="/images/about/brand-story-lace-1x1-600.webp"
            alt="Close-up of the ivory lace's floral pattern"
            ratio="1/1"
            wrapperClassName="!absolute bottom-0 right-0 w-[44%] rounded-xl2 ring-8 ring-white"
            sizes="(min-width: 768px) 20vw, 44vw"
          />
          <p className="absolute left-[calc(77%-2rem)] top-[9%] grid md:left-auto md:right-[1%] h-20 w-20 place-items-center rounded-full bg-amber-deep text-center font-display text-[15px] font-semibold leading-tight text-white shadow-soft sm:h-24 sm:w-24 sm:text-lg">
            Cut by
            <br />
            the yard
          </p>
        </div>
        <div>
          <p className="eyebrow">Our story</p>
          <h2 className="mt-2 text-4xl font-medium leading-tight sm:text-5xl">Dear fabrics, dear moments.</h2>
          <div className="mt-5 space-y-4 text-muted">
            <p>We started Dear Fabrics to make beautiful fabric simple to buy: honest photos, clear prices by the yard, and the length you actually need.</p>
            <p>Every piece is chosen by hand for its colour, drape and finish, then cut and packed with care in our stores across Nigeria.</p>
          </div>
          {/* One line at every width: 12px on the narrowest phones, stepping up as room allows. */}
          <ul className="mt-6 flex gap-1.5 min-[380px]:gap-2" aria-label="What we promise">
            {["Hand-picked", "True colour", "Packed with care"].map((label) => (
              <li key={label} className="whitespace-nowrap rounded-full bg-cream-200 px-2.5 py-2 text-xs font-medium text-ink min-[380px]:px-3 min-[380px]:text-[13px] sm:px-4 sm:text-sm md:px-3 md:text-[13px] lg:px-4 lg:text-sm">
                {label}
              </li>
            ))}
          </ul>
          <Link to="/about" className="group mt-7 inline-flex min-h-[44px] items-center gap-2 border-b border-ink font-medium text-ink">
            Read our story <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </section>

      {/* SOCIAL */}
      <section className="container-site mt-16 sm:mt-24">
        <div className="relative overflow-hidden rounded-xl2 bg-amber px-6 py-12 text-center sm:px-12">
          <RayLines className="absolute -bottom-10 left-1/2 h-48 w-[32rem] -translate-x-1/2 text-ink/20" />
          <h2 className="relative text-3xl font-medium sm:text-4xl">Need help choosing?</h2>
          <p className="relative mx-auto mt-3 max-w-lg text-ink/80">Send us a message on WhatsApp for swatches, colour matching and yardage advice, or follow along for new drops.</p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3">
            {wa && (
              <a href={wa} target="_blank" rel="noreferrer" className="btn-primary">
                <MessageCircle className="h-4 w-4" /> Chat on WhatsApp
              </a>
            )}
            {settings?.instagram_url && (
              <a href={settings.instagram_url} target="_blank" rel="noreferrer" className="btn-outline">
                <Instagram className="h-4 w-4" /> Follow on Instagram
              </a>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
