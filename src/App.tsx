import { lazy } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { StoreLayout } from "./components/layout/StoreLayout";
import Home from "./pages/Home";

// Storefront routes are code-split; the admin is a separate lazy bundle under /admin/*.
const Shop = lazy(() => import("./pages/Shop"));
const Product = lazy(() => import("./pages/Product"));
const Cart = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const OrderConfirmation = lazy(() => import("./pages/OrderConfirmation"));
const Track = lazy(() => import("./pages/Track"));
const Sale = lazy(() => import("./pages/Sale"));
const Static = {
  About: lazy(() => import("./pages/StaticPages").then((m) => ({ default: m.About }))),
  Contact: lazy(() => import("./pages/StaticPages").then((m) => ({ default: m.Contact }))),
  DeliveryReturns: lazy(() => import("./pages/StaticPages").then((m) => ({ default: m.DeliveryReturns }))),
  Faq: lazy(() => import("./pages/StaticPages").then((m) => ({ default: m.Faq }))),
  Privacy: lazy(() => import("./pages/StaticPages").then((m) => ({ default: m.Privacy }))),
  Terms: lazy(() => import("./pages/StaticPages").then((m) => ({ default: m.Terms }))),
  NotFound: lazy(() => import("./pages/StaticPages").then((m) => ({ default: m.NotFound }))),
};
const AdminApp = lazy(() => import("./admin/AdminApp"));

export const routes = [
  {
    path: "/",
    element: <StoreLayout />,
    children: [
      { index: true, element: <Home /> },
      { path: "shop", element: <Shop /> },
      { path: "shop/:categorySlug", element: <Shop /> },
      { path: "product/:slug", element: <Product /> },
      { path: "cart", element: <Cart /> },
      { path: "checkout", element: <Checkout /> },
      { path: "order/:orderId", element: <OrderConfirmation /> },
      { path: "track", element: <Track /> },
      { path: "sale/:slug", element: <Sale /> },
      { path: "about", element: <Static.About /> },
      { path: "contact", element: <Static.Contact /> },
      { path: "delivery-returns", element: <Static.DeliveryReturns /> },
      { path: "faq", element: <Static.Faq /> },
      { path: "privacy", element: <Static.Privacy /> },
      { path: "terms", element: <Static.Terms /> },
      { path: "*", element: <Static.NotFound /> },
    ],
  },
  { path: "/admin/*", element: <AdminApp /> },
];

const router = createBrowserRouter(routes);

export default function App() {
  return <RouterProvider router={router} />;
}
