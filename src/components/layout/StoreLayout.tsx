import clsx from "clsx";
import { Menu, MessageCircle, Search, ShoppingBag } from "lucide-react";
import { InstagramIcon as Instagram } from "@/components/brand/SocialIcons";
import { Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Logo, PageSpinner } from "../brand/Brand";
import { CartDrawer } from "../cart/CartDrawer";
import { Overlay } from "../ui/Overlay";
import { SiteSearch } from "../search/SiteSearch";
import { subscribeNewsletter } from "@/lib/api/catalog";
import { whatsappLink } from "@/lib/format";
import { useCategories, useSettings } from "@/lib/queries";
import { cartCount, useCart } from "@/store/cart";

export function StoreLayout() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only z-50 rounded bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <Header />
      <main id="main" className="flex flex-1 flex-col">
        <Suspense fallback={<PageSpinner />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <CartDrawer />
      <CartAnnouncer />
    </div>
  );
}

/** Screen-reader announcement whenever the cart changes. */
function CartAnnouncer() {
  const announcement = useCart((s) => s.announcement);
  return (
    <div aria-live="polite" aria-atomic="true" className="sr-only">
      {announcement}
    </div>
  );
}

function Header() {
  const categories = useCategories();
  const lines = useCart((s) => s.lines);
  const openCart = useCart((s) => s.open);
  const count = cartCount(lines);
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const searchIconRef = useRef<SVGSVGElement>(null);
  const [searchPos, setSearchPos] = useState<CSSProperties>();
  // The search panel drops from the header, 8px below it. Phones: spans the header container's content width.
  // Larger screens: its right edge sits on the magnifying glass's right edge.
  const placeSearch = useCallback(() => {
    const icon = searchIconRef.current?.getBoundingClientRect();
    const headerEl = headerRef.current;
    const container = headerEl?.firstElementChild as HTMLElement | null;
    if (!icon || !headerEl || !container) return;
    const top = Math.round(headerEl.getBoundingClientRect().bottom + 8);
    const viewport = document.documentElement.clientWidth;
    if (window.matchMedia("(max-width: 639px)").matches) {
      const box = container.getBoundingClientRect();
      const cs = getComputedStyle(container);
      setSearchPos({
        top,
        left: Math.round(box.left + parseFloat(cs.paddingLeft)),
        right: Math.round(viewport - box.right + parseFloat(cs.paddingRight)),
      });
      return;
    }
    setSearchPos({
      top,
      right: Math.round(viewport - icon.right),
      width: `min(32rem, ${Math.round(icon.right) - 12}px)`,
    });
  }, []);
  // Re-measure once open (the scroll lock can remove the scrollbar and shift the header) and on resize.
  useEffect(() => {
    if (!search) return;
    placeSearch();
    window.addEventListener("resize", placeSearch);
    return () => window.removeEventListener("resize", placeSearch);
  }, [search, placeSearch]);
  const { pathname } = useLocation();
  useEffect(() => setMenu(false), [pathname]);

  const navCls = ({ isActive }: { isActive: boolean }) =>
    clsx("relative py-2 text-sm font-medium transition hover:text-ink", isActive ? "text-ink after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:bg-amber" : "text-muted");

  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-line/70 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <div className="container-site flex h-16 items-center gap-3 lg:h-20">
        <button className="btn-ghost -ml-2 h-11 w-11 px-0 lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <Logo className="h-9 lg:h-11" />
        <nav className="ml-8 hidden items-center gap-6 lg:flex" aria-label="Main">
          <NavLink to="/shop" end className={navCls}>
            Shop all
          </NavLink>
          {categories.data?.map((c) => (
            <NavLink key={c.id} to={`/shop/${c.slug}`} className={navCls}>
              {c.name}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <button className="btn-ghost h-11 w-11 px-0" onClick={() => {
              placeSearch();
              setSearch(true);
            }}
            aria-label="Search fabrics"
          >
            <Search ref={searchIconRef} className="h-5 w-5" />
          </button>
          <button className="btn-ghost relative h-11 w-11 px-0" onClick={openCart} aria-label={`Open cart, ${count} item${count === 1 ? "" : "s"}`}>
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && (
              <span className="absolute right-1 top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber px-1 text-[11px] font-bold text-ink" aria-hidden>
                {count}
              </span>
            )}
          </button>
        </div>
      </div>

      <Overlay open={menu} onClose={() => setMenu(false)} title="Menu" side="left">
        <nav className="flex flex-col p-2" aria-label="Mobile">
          <Link to="/shop" className="rounded-xl px-4 py-3.5 text-lg font-medium hover:bg-cream">
            Shop all
          </Link>
          {categories.data?.map((c) => (
            <Link key={c.id} to={`/shop/${c.slug}`} className="rounded-xl px-4 py-3.5 text-lg font-medium hover:bg-cream">
              {c.name}
            </Link>
          ))}
          <hr className="my-3 border-line" />
          {[
            ["/track", "Track an order"],
            ["/about", "About us"],
            ["/delivery-returns", "Delivery & returns"],
            ["/faq", "FAQ"],
            ["/contact", "Contact"],
          ].map(([to, label]) => (
            <Link key={to} to={to} className="rounded-xl px-4 py-3 text-muted hover:bg-cream hover:text-ink">
              {label}
            </Link>
          ))}
        </nav>
      </Overlay>

      <Overlay open={search} onClose={() => setSearch(false)} title="Search" side="anchor" style={searchPos}>
        <SiteSearch onDone={() => setSearch(false)} />
      </Overlay>
    </header>
  );
}

function Footer() {
  const settings = useSettings().data;
  const categories = useCategories().data;
  const wa = whatsappLink(settings?.whatsapp_number, "Hello Dear Fabrics, I have a question.");
  // The footer's mt-20 is mirrored by .page-tinted in index.css: keep them in sync.
  return (
    <footer className="mt-20 bg-ink text-white/80">
      <div className="container-site grid gap-10 py-14 md:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4">
          <Logo variant="gold" className="h-12" />
          <p className="max-w-xs text-sm">Premium fabrics, cut to your length and delivered across Nigeria.</p>
          <div className="flex gap-2">
            {settings?.instagram_url && (
              <a href={settings.instagram_url} target="_blank" rel="noreferrer" className="grid h-11 w-11 place-items-center rounded-full border border-white/20 hover:border-amber hover:text-amber" aria-label="Dear Fabrics on Instagram">
                <Instagram className="h-5 w-5" />
              </a>
            )}
            {wa && (
              <a href={wa} target="_blank" rel="noreferrer" className="grid h-11 w-11 place-items-center rounded-full border border-white/20 hover:border-amber hover:text-amber" aria-label="Chat with us on WhatsApp">
                <MessageCircle className="h-5 w-5" />
              </a>
            )}
          </div>
        </div>
        <FooterCol title="Shop" links={[["/shop", "All fabrics"], ...(categories ?? []).map((c) => [`/shop/${c.slug}`, c.name] as [string, string])]} />
        <FooterCol
          title="Help"
          links={[
            ["/track", "Track an order"],
            ["/delivery-returns", "Delivery & returns"],
            ["/faq", "FAQ"],
            ["/contact", "Contact"],
            ["/about", "About"],
          ]}
        />
        <Newsletter />
      </div>
      <div className="border-t border-white/10">
        <div className="container-site flex flex-col gap-2 py-5 text-xs text-white/60 sm:flex-row sm:justify-between">
          <p>© {new Date().getFullYear()} Dear Fabrics. All rights reserved.</p>
          <p className="flex gap-4">
            <Link to="/privacy" className="hover:text-white">Privacy</Link>
            <Link to="/terms" className="hover:text-white">Terms</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.18em] text-amber">{title}</h2>
      <ul className="mt-4 space-y-1">
        {links.map(([to, label]) => (
          <li key={to}>
            <Link to={to} className="inline-block py-1.5 text-sm hover:text-white">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Newsletter() {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const email = new FormData(e.currentTarget).get("email")?.toString() ?? "";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setState("error");
    setState("busy");
    try {
      await subscribeNewsletter(email);
      setState("done");
    } catch {
      setState("error");
    }
  };
  return (
    <div>
      <h2 className="font-sans text-xs font-semibold uppercase tracking-[0.18em] text-amber">New arrivals, first</h2>
      <p className="mt-4 text-sm">Fresh drops and sale alerts. No spam.</p>
      {state === "done" ? (
        <p className="mt-4 text-sm text-amber" role="status">Thank you, you're on the list.</p>
      ) : (
        <form onSubmit={submit} className="mt-4 flex gap-2" noValidate>
          <label htmlFor="newsletter-email" className="sr-only">Email address</label>
          <input id="newsletter-email" name="email" type="email" required placeholder="you@example.com" className="input border-white/20 bg-white/5 text-white placeholder:text-white/50" aria-invalid={state === "error"} aria-describedby={state === "error" ? "newsletter-err" : undefined} />
          <button className="btn-amber shrink-0" disabled={state === "busy"}>Join</button>
        </form>
      )}
      {state === "error" && <p id="newsletter-err" className="mt-2 text-sm text-red-300">Please enter a valid email.</p>}
    </div>
  );
}
