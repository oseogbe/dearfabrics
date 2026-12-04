# Dear Fabrics: image style spec

Every generated image reuses this spec so the set reads as one family. Generated images are
**placeholders/editorial only**; real product photos replace them (see `IMAGES.md`).

## Tool

Higgsfield MCP, model `gpt_image_2_6` (GPT Image 2.6).
- Editorial/hero/category/campaign/product covers: `quality: medium`, `resolution: 2k`.
- Product texture close-ups: `quality: low`, `resolution: 1k`.
- Exported locally to WebP with `scripts/process_images.py` at the standard sizes below.

## Base prompt (prefix for every generation)

> Editorial photograph for a premium Nigerian fabric boutique. Soft natural window light from
> the left, warm off-white and warm-neutral backdrop with a subtle amber undertone, shallow depth
> of field focused on the fabric texture, true-to-life colours, clean minimal composition with
> generous negative space, photorealistic, 50mm lens, rich detail in weave, lace and sheen.
> No text, no letters, no logos, no watermarks, no labels, no price tags.

## Rules

- Light: soft, natural, directional (window light). No hard flash, no coloured gels.
- Backgrounds: off-white `#FAF7F2`, warm neutral linen/plaster, or a subtle amber tint. Never busy.
- Focus: the fabric is the hero; shallow depth of field on the texture.
- People/styling: Nigerian context only (e.g. a Nigerian woman in an aso-ebi lace gown, a Nigerian
  man in an agbada/kaftan). Faces optional; prefer cropped/three-quarter, editorial, dignified.
- Nothing in the image may be readable text, logos or watermarks.
- Colour honesty: describe each fabric's real colour precisely in the prompt; never "stylise" it.

## Hero carousel banners

Template (GPT Image 2.6, 21:9, 2k, `quality: high`): photorealistic fashion advertising photograph, wide 21:9
banner; model(s) on the right half (about 50–93% of the width); left 45% calm and darker, empty, for the headline;
warm low-key side lighting from the right, soft shadows, shallow depth of field, sharp fabric detail. Every
model is an entirely fictional person; reference photos inform styling only and are not uploaded.

## Formats

| Use | Aspect | Exported widths | Path |
| --- | --- | --- | --- |
| Product card + gallery | 4:5 | 400 / 800 / 1600 | `public/images/products/<slug>-<n>-<w>.webp` |
| Category tile | 1:1 | 800 | `public/images/categories/<slug>-tile.webp` |
| Category banner | 16:9 | 1920 | `public/images/categories/<slug>-banner.webp` |
| Home hero carousel slide | 21:9 + 9:16 phone crop (subject-centred, faces in the top half) | 1280 / 1920 / 2560 and 640 (built-in) or 720 / 1080 (uploaded) | `public/images/hero/slides/<slug>-<ratio>-<w>.webp` |
| Campaign banner | 16:9 + 4:5 mobile | 1920 and 1080 | `public/images/campaigns/<slug>-<ratio>.webp` |
| About / brand story | 4:5 | 800 | `public/images/about/<name>-4x5-800.webp` |

Budgets: cards (400/800) under ~250 KB (the pipeline targets ≤ 80 KB at 400 px).

## Process

1. Generate in batches by section (hero + categories, then products by category, then campaigns + about).
2. Review each batch side by side; regenerate anything off-style (wrong colour, visible text, odd anatomy, busy background).
3. Record prompt, job id and placeholder status in `IMAGES.md`.
