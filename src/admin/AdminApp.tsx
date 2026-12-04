import clsx from "clsx";
import {
  BarChart3,
  Boxes,
  FolderTree,
  House,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Receipt,
  Settings as SettingsIcon,
  Truck,
  Users,
} from "lucide-react";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { Helmet } from "react-helmet-async";
import { Link, Navigate, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { PageSpinner, SunburstMark } from "@/components/brand/Brand";
import { Overlay } from "@/components/ui/Overlay";
import { signOut } from "@/lib/api/admin";
import { paystackMode } from "@/lib/config";
import { AuthProvider, useAuth } from "./auth";
import Login from "./pages/Login";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Products = lazy(() => import("./pages/Products"));
const ProductEdit = lazy(() => import("./pages/ProductEdit"));
const Categories = lazy(() => import("./pages/Categories"));
const Orders = lazy(() => import("./pages/Orders"));
const OrderDetail = lazy(() => import("./pages/OrderDetail"));
const Shipments = lazy(() => import("./pages/Shipments"));
const Reports = lazy(() => import("./pages/Reports"));
const Campaigns = lazy(() => import("./pages/Campaigns"));
const CampaignEdit = lazy(() => import("./pages/CampaignEdit"));
const Customers = lazy(() => import("./pages/Customers"));
const Homepage = lazy(() => import("./pages/Homepage"));
const Settings = lazy(() => import("./pages/Settings"));

const NAV: { to: string; label: string; icon: typeof Boxes; ownerOnly?: boolean; end?: boolean }[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/orders", label: "Orders", icon: Receipt },
  { to: "/admin/shipments", label: "Shipments", icon: Truck },
  { to: "/admin/products", label: "Products", icon: Package },
  { to: "/admin/categories", label: "Categories", icon: FolderTree },
  { to: "/admin/campaigns", label: "Campaigns", icon: Megaphone },
  { to: "/admin/content", label: "Content", icon: House },
  { to: "/admin/reports", label: "Reports", icon: BarChart3 },
  { to: "/admin/customers", label: "Customers", icon: Users },
  { to: "/admin/settings", label: "Settings", icon: SettingsIcon, ownerOnly: true },
];

export default function AdminApp() {
  return (
    <AuthProvider>
      {/* Admin is never indexed. */}
      <Helmet>
        <meta name="robots" content="noindex, nofollow" />
        <title>Admin · Dear Fabrics</title>
      </Helmet>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route path="*" element={<Protected />} />
      </Routes>
    </AuthProvider>
  );
}

function Protected() {
  const { session, profile, loading, isOwner } = useAuth();
  const location = useLocation();
  if (loading) return <PageSpinner />;
  if (!session) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  if (!profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <SunburstMark className="h-14" />
        <h1 className="font-display text-3xl font-medium">No admin access</h1>
        <p className="max-w-sm text-muted">This account isn't set up as store staff. Ask the owner to add you in Settings → Staff.</p>
        <button className="btn-outline" onClick={() => signOut()}>Sign out</button>
      </div>
    );
  }
  const ownerOnly = (el: ReactNode) => (isOwner ? el : <Navigate to="/admin" replace />);
  return (
    <Shell>
      <Suspense fallback={<PageSpinner />}>
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="products" element={<Products />} />
          <Route path="products/new" element={<ProductEdit />} />
          <Route path="products/:id" element={<ProductEdit />} />
          <Route path="categories" element={<Categories />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="shipments" element={<Shipments />} />
          <Route path="reports" element={<Reports />} />
          <Route path="campaigns" element={<Campaigns />} />
          <Route path="campaigns/new" element={<CampaignEdit />} />
          <Route path="campaigns/:id" element={<CampaignEdit />} />
          <Route path="customers" element={<Customers />} />
          <Route path="content" element={<Homepage />} />
          <Route path="homepage" element={<Navigate to="/admin/content" replace />} />
          <Route path="settings" element={ownerOnly(<Settings />)} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </Suspense>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const { profile, isOwner } = useAuth();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => !n.ownerOnly || isOwner);
  const nav = (
    <nav className="flex flex-col gap-0.5 p-3" aria-label="Admin">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={() => setOpen(false)}
          className={({ isActive }) => clsx("flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium", isActive ? "bg-ink text-white" : "text-ink hover:bg-cream-200")}
        >
          <Icon className="h-4 w-4" aria-hidden /> {label}
        </NavLink>
      ))}
    </nav>
  );
  const footer = (
    <div className="space-y-2 border-t border-line p-4 text-xs text-muted">
      <p className="truncate">{profile?.full_name ?? profile?.email} · <span className="font-semibold capitalize text-ink">{profile?.role}</span></p>
      <p>
        Paystack:{" "}
        <span className={clsx("font-semibold", paystackMode === "live" ? "text-emerald-800" : "text-amber-deep")}>{paystackMode === "live" ? "LIVE" : paystackMode === "test" ? "TEST mode" : "not configured"}</span>
      </p>
      <button className="flex items-center gap-2 py-2 font-medium text-ink hover:underline" onClick={() => signOut()}>
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </div>
  );

  // bottom tab bar (mobile): the 4 things the owner does on the go
  const tabs = items.filter((n) => ["/admin", "/admin/orders", "/admin/shipments", "/admin/products"].includes(n.to));

  return (
    <div className="min-h-screen bg-cream lg:grid lg:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-white lg:flex">
        <Link to="/admin" className="flex items-center gap-2 px-5 py-5">
          <SunburstMark className="h-8" />
          <span className="font-display text-xl font-medium">Admin</span>
        </Link>
        <div className="flex-1 overflow-y-auto">{nav}</div>
        {footer}
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-white px-3 lg:hidden">
        <button className="btn-ghost h-11 w-11 px-0" onClick={() => setOpen(true)} aria-label="Open admin menu">
          <Menu className="h-5 w-5" />
        </button>
        <SunburstMark className="h-7" />
        <span className="font-display text-lg font-medium">Dear Fabrics Admin</span>
        {paystackMode !== "live" && <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase">Test</span>}
      </header>
      <Overlay open={open} onClose={() => setOpen(false)} title="Admin menu" side="left">
        {nav}
        {footer}
      </Overlay>

      <main className="min-w-0 px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-line bg-white pb-safe lg:hidden" aria-label="Quick">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => clsx("flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px]", isActive ? "font-semibold text-ink" : "text-muted")}>
            <Icon className="h-5 w-5" aria-hidden /> {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
