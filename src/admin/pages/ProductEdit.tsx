import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import { z } from "zod";
import { PageSpinner } from "@/components/brand/Brand";
import { ErrorNote } from "@/components/ui/bits";
import { getAdminProduct, listAllCategories, listLocations, saveProduct } from "@/lib/api/admin";
import { koboToNaira, nairaToKobo } from "@/lib/format";
import { slugify } from "@domain/locations.ts";
import { isStockValidForRule, unitPriceFieldLabel } from "@domain/yardage.ts";
import { ImageManager } from "../components/ImageManager";
import { Card, errMsg, Field, PageHeader, useToast } from "../ui";

const schema = z.object({
  name: z.string().trim().min(2, "Enter a name").max(120),
  slug: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes"),
  category_id: z.string().uuid("Choose a category"),
  location_id: z.string().uuid("Choose the location this fabric ships from"),
  description: z.string().trim().max(2000).optional(),
  material: z.string().trim().max(120).optional(),
  width: z.string().trim().max(40).optional(),
  care: z.string().trim().max(200).optional(),
  origin: z.string().trim().max(80).optional(),
  colours: z.string().trim().max(200).optional(),
  price_naira: z.coerce.number({ invalid_type_error: "Enter a price" }).positive("Enter a price").max(10_000_000),
  stock_yards: z.coerce.number().int("Whole yards only").min(0),
  low_stock_threshold: z.coerce.number().int().min(0),
  featured: z.boolean(),
  status: z.enum(["draft", "active", "archived"]),
});
type Values = z.infer<typeof schema>;

export default function ProductEdit() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const product = useQuery({ queryKey: ["admin-product", id], queryFn: () => getAdminProduct(id!), enabled: !isNew });
  const categories = useQuery({ queryKey: ["categories", "all"], queryFn: listAllCategories });
  const locations = useQuery({ queryKey: ["locations", "all"], queryFn: listLocations });
  const [serverError, setServerError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(!isNew);

  const { register, handleSubmit, watch, reset, setValue, setError, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { status: "draft", featured: false, low_stock_threshold: 10, stock_yards: 0, colours: "" },
  });

  useEffect(() => {
    const p = product.data;
    if (!p) return;
    reset({
      name: p.name,
      slug: p.slug,
      category_id: p.category_id,
      location_id: p.location_id,
      description: p.description ?? "",
      material: p.material ?? "",
      width: p.width ?? "",
      care: p.care ?? "",
      origin: p.origin ?? "",
      colours: p.colours.join(", "),
      price_naira: koboToNaira(p.unit_price),
      stock_yards: p.stock_yards,
      low_stock_threshold: p.low_stock_threshold,
      featured: p.featured,
      status: p.status,
    });
  }, [product.data, reset]);

  const name = watch("name");
  useEffect(() => {
    if (!slugTouched && name) setValue("slug", slugify(name));
  }, [name, slugTouched, setValue]);

  const category = categories.data?.find((c) => c.id === watch("category_id"));
  const rule = category ? { pricingUnitYards: category.pricing_unit_yards } : { pricingUnitYards: 1 };
  const currentLocation = watch("location_id");
  const locationOptions = (locations.data ?? []).filter((l) => l.is_active || l.id === currentLocation);

  const onSubmit = async (v: Values) => {
    setServerError(null);
    if (!isStockValidForRule(rule, v.stock_yards)) {
      setError("stock_yards", { message: `${category?.name ?? "This category"} stock must be a multiple of ${rule.pricingUnitYards} yards.` });
      return;
    }
    try {
      const saved = await saveProduct({
        id,
        name: v.name,
        slug: v.slug,
        category_id: v.category_id,
        location_id: v.location_id,
        description: v.description || null,
        material: v.material || null,
        width: v.width || null,
        care: v.care || null,
        origin: v.origin || null,
        colours: (v.colours ?? "").split(",").map((c) => c.trim().toLowerCase()).filter(Boolean),
        unit_price: nairaToKobo(v.price_naira),
        stock_yards: v.stock_yards,
        low_stock_threshold: v.low_stock_threshold,
        featured: v.featured,
        status: v.status,
      });
      qc.invalidateQueries({ queryKey: ["admin-products"] });
      qc.invalidateQueries({ queryKey: ["admin-product", saved.id] });
      toast.show("Product saved");
      if (isNew) navigate(`/admin/products/${saved.id}`, { replace: true });
    } catch (e) {
      setServerError(errMsg(e));
    }
  };

  if (!isNew && product.isLoading) return <PageSpinner />;

  return (
    <div className="max-w-5xl">
      <Link to="/admin/products" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" /> Products</Link>
      <PageHeader
        title={isNew ? "New product" : product.data?.name ?? "Product"}
        actions={!isNew && product.data?.status === "active" && <a href={`/product/${product.data.slug}`} target="_blank" rel="noreferrer" className="btn-ghost text-sm"><ExternalLink className="h-4 w-4" /> View in store</a>}
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Card title="Details">
            <div className="grid gap-4">
              <Field label="Name" error={errors.name?.message} htmlFor="name"><input id="name" className="input" {...register("name")} /></Field>
              <Field label="URL slug" error={errors.slug?.message} htmlFor="slug" hint={`/product/${watch("slug") || "…"}`}>
                <input id="slug" className="input" {...register("slug", { onChange: () => setSlugTouched(true) })} />
              </Field>
              <Field label="Description" htmlFor="description"><textarea id="description" rows={4} className="input" {...register("description")} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Material" htmlFor="material"><input id="material" className="input" {...register("material")} /></Field>
                <Field label="Width" htmlFor="width" hint="e.g. 52 in"><input id="width" className="input" {...register("width")} /></Field>
                <Field label="Care" htmlFor="care"><input id="care" className="input" {...register("care")} /></Field>
                <Field label="Origin" htmlFor="origin"><input id="origin" className="input" {...register("origin")} /></Field>
              </div>
              <Field label="Colour tags" htmlFor="colours" hint="Comma separated, used for the shop colour filter, e.g. ivory, gold"><input id="colours" className="input" {...register("colours")} /></Field>
            </div>
          </Card>

          <Card title="Photos">
            {isNew || !product.data ? (
              <p className="text-sm text-muted">Save the product first, then add photos.</p>
            ) : (
              <ImageManager productId={product.data.id} productName={product.data.name} images={product.data.images} onChange={() => qc.invalidateQueries({ queryKey: ["admin-product", id] })} onToast={toast.show} />
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Organisation">
            <div className="grid gap-4">
              <Field label="Status" htmlFor="status">
                <select id="status" className="input" {...register("status")}>
                  <option value="draft">Draft (hidden)</option>
                  <option value="active">Active (in store)</option>
                  <option value="archived">Archived</option>
                </select>
              </Field>
              <Field label="Category" error={errors.category_id?.message} htmlFor="category_id">
                <select id="category_id" className="input" {...register("category_id")} defaultValue="">
                  <option value="" disabled>Choose…</option>
                  {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="Location (ships from)" error={errors.location_id?.message} htmlFor="location_id" hint="Required. Manage cities in Settings → Locations.">
                <select id="location_id" className="input" {...register("location_id")} defaultValue="" required>
                  <option value="" disabled>Choose…</option>
                  {locationOptions.map((l) => <option key={l.id} value={l.id}>{l.name}{!l.is_active && " (inactive)"}</option>)}
                </select>
              </Field>
              <label className="flex min-h-[44px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5 accent-ink" {...register("featured")} /> Featured</label>
            </div>
          </Card>

          <Card title="Price & stock">
            <div className="grid gap-4">
              <Field label={`${unitPriceFieldLabel(rule)} (₦)`} error={errors.price_naira?.message} htmlFor="price">
                <input id="price" className="input" inputMode="decimal" {...register("price_naira")} />
              </Field>
              {category && (
                <p className="rounded-lg bg-cream px-3 py-2 text-xs text-muted">
                  {category.name}: sold in {category.allowed_yardages.join(", ")} yds{category.pricing_unit_yards > 1 && ` (${category.pricing_unit_yards}-yard pieces)`}.
                </p>
              )}
              <Field label="Stock (yards)" error={errors.stock_yards?.message} htmlFor="stock" hint={rule.pricingUnitYards > 1 ? `Must be a multiple of ${rule.pricingUnitYards}` : undefined}>
                <input id="stock" className="input" inputMode="numeric" {...register("stock_yards")} />
              </Field>
              <Field label="Low-stock alert at (yards)" error={errors.low_stock_threshold?.message} htmlFor="low">
                <input id="low" className="input" inputMode="numeric" {...register("low_stock_threshold")} />
              </Field>
            </div>
          </Card>

          {serverError && <ErrorNote>{serverError}</ErrorNote>}
          <button className="btn-primary w-full" disabled={isSubmitting}>{isSubmitting ? "Saving…" : isNew ? "Create product" : "Save changes"}</button>
        </div>
      </form>
      {toast.node}
    </div>
  );
}
