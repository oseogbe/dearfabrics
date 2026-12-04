# Images

Every image on the site, where it came from, and whether it is a **placeholder**.

> **Every generated image is a PLACEHOLDER.** Generated images are fine for editorial/brand use (hero,
> category, campaign, About), but **product photos must be real**: customers judge pattern, colour and texture
> from them. Replace every product image by uploading real photos in Admin → Products → Photos, then delete the
> images tagged "Placeholder". Higgsfield may be used to *enhance/standardise* real photos (lighting, colour
> accuracy, background clean-up, canvas extension) but must never change a fabric's pattern, colours, texture or sheen.

- Tool: **Higgsfield MCP**, model `gpt_image_2_6` (GPT Image 2.6). Style spec: [`docs/image-style.md`](docs/image-style.md).
- Raw generations are kept locally in `assets/generated-raw/` (git-ignored); `scripts/process_images.py` crops/resizes/encodes them.
- Quality: `medium/2k` = editorial + product covers; `low/1k+ref` = texture close-ups (896×1120 source, so the 1600 px variant is a mild upscale).
- **Editable in the admin:** hero slides and the Our story / About photos are managed in Admin → Content (database
  tables `home_slides` and `site_images`). The files listed below are the launch versions they start with.
- **Enhanced product photos** (Admin → Products → Photos → ✨) are tagged *Enhanced*: background replaced from an AI
  mask, colour corrected, but the fabric pixels are always the original photo's (see README §5).
- Brand files (`public/brand/*`, favicons) are derived from the supplied `assets/` logo/icon: **real, not generated**.
- Known prop note: `about-brand-story` and the men's fabrics banner include a tape measure with small numerals.

## Home hero carousel

21:9 banners: subject on the right half (about 50–93% of the width), the left ~45% kept clear for the text.
The 9:16 phone crop (fills the phone screen, text over its lower half) is cut from the same banner, centred on the subject (`HERO_SLIDES` in `scripts/process_images.py`).
Models are **fictional**: prompts were written from the styling of the photos in `references/` (garment, colour, drape),
but the photos themselves were never sent to the generator, and each composition changes pose and backdrop.
Slide copy and links live in `HERO_SLIDES` in `src/pages/Home.tsx`.

| Image | File(s) | Higgsfield job | Quality | Prompt / edit | Status |
| --- | --- | --- | --- | --- | --- |
| `hero-slide-lace` | `public/images/hero/slides/lace-21x9-{1280,1920,2560}.webp`<br>`public/images/hero/slides/lace-9x16-640.webp` | `18c1ff41-fd8b-4485-bd54-21ba858312c9` | high/2k | Woman in a champagne-gold beaded lace mermaid gown, side profile mid-step, cocoa studio backdrop. | Generated placeholder (editorial) |
| `hero-slide-aso-ebi` | `public/images/hero/slides/aso-ebi-21x9-{1280,1920,2560}.webp`<br>`public/images/hero/slides/aso-ebi-9x16-640.webp` | `08b36a82-f1d7-49ba-a7e4-cfcc31f1ac1f` | high/2k | Couple in sage-green lace, agbada and aso-oke gele/fila, facing each other in an olive arched doorway. | Generated placeholder (editorial) |
| `hero-slide-mens` | `public/images/hero/slides/mens-21x9-{1280,1920,2560}.webp`<br>`public/images/hero/slides/mens-9x16-640.webp` | `ad5be0ac-36d4-42ce-b954-03bed13513b6` | high/2k | Man seated on a carved stool in a chocolate agbada with an embroidered chest panel, walnut studio backdrop. | Generated placeholder (editorial) |
| `hero-slide-ankara` | `public/images/hero/slides/ankara-21x9-{1280,1920,2560}.webp`<br>`public/images/hero/slides/ankara-9x16-640.webp` | `bb5d757a-4492-4edc-ab7a-35b731c93ab1` | high/2k | Woman walking in a geometric Ankara off-shoulder dress with bell sleeves and matching wrap, terracotta backdrop. | Generated placeholder (editorial) |
| `hero-slide-chiffon` | `public/images/hero/slides/chiffon-21x9-{1280,1920,2560}.webp`<br>`public/images/hero/slides/chiffon-9x16-640.webp` | `7d71104d-eb7f-44cc-a70b-8d657009810d` | high/2k | Woman seated on a plaster plinth in a draped saffron adire-style silk kaftan, sand arched alcove. | Generated placeholder (editorial) |

## Share image

| Image | File(s) | Higgsfield job | Quality | Prompt / edit | Status |
| --- | --- | --- | --- | --- | --- |
| `hero-16x9` | `public/images/og/dear-fabrics-og.jpg` | `6f051e9e-eed9-4175-a1cd-6ebdd8f934d0` | medium/2k | Layered Ankara, ivory lace and blush chiffon still life (the earlier home hero, now used only for the Open Graph image). | Generated placeholder (editorial) |

## Categories

| Image | File(s) | Higgsfield job | Quality | Prompt / edit | Status |
| --- | --- | --- | --- | --- | --- |
| `cat-lace-tile` | `public/images/categories/lace-tile.webp` | `9155e5e4-6abe-41a3-8546-c502e2620a03` | medium/2k | Category still life (tile 1:1 / banner 16:9) in the base style. | Generated placeholder (editorial) |
| `cat-ankara-tile` | `public/images/categories/ankara-tile.webp` | `286b12ad-bb84-4967-b7ba-74059caf8cca` | medium/2k | Category still life (tile 1:1 / banner 16:9) in the base style. | Generated placeholder (editorial) |
| `cat-linen-banner` | `public/images/categories/linen-banner.webp` | `d34d9c28-1897-40ee-b258-00a30807f9dd` | medium/2k | Category still life (tile 1:1 / banner 16:9) in the base style. | Generated placeholder (editorial) |
| `cat-linen-tile` | `public/images/categories/linen-tile.webp` | `7754b007-f468-451e-a90d-19b2e2fc75f1` | medium/2k | Category still life (tile 1:1 / banner 16:9) in the base style. | Generated placeholder (editorial) |
| `cat-mens-fabrics-tile` | `public/images/categories/mens-fabrics-tile.webp` | `89abc9d9-5be2-430f-bf7b-99cac8ca02d0` | medium/2k | Category still life (tile 1:1 / banner 16:9) in the base style. | Generated placeholder (editorial) |
| `cat-chiffon-tile` | `public/images/categories/chiffon-tile.webp` | `5f567b68-e9de-48c7-b370-45085619837f` | medium/2k | Category still life (tile 1:1 / banner 16:9) in the base style. | Generated placeholder (editorial) |
| `cat-lace-banner` | `public/images/categories/lace-banner.webp` | `1a3b382a-cf3b-4bf5-9225-9127e9794d83` | medium/2k | Category still life (tile 1:1 / banner 16:9) in the base style. | Generated placeholder (editorial) |
| `cat-ankara-banner` | `public/images/categories/ankara-banner.webp` | `8c3f2265-1fe4-4b04-81ae-df039669998c` | medium/2k | Category still life (tile 1:1 / banner 16:9) in the base style. | Generated placeholder (editorial) |
| `cat-chiffon-banner` | `public/images/categories/chiffon-banner.webp` | `7f3248d8-95a0-4541-806b-380f82fca762` | medium/2k | Category still life (tile 1:1 / banner 16:9) in the base style. | Generated placeholder (editorial) |
| `cat-mens-fabrics-banner` | `public/images/categories/mens-fabrics-banner.webp` | `4487fc97-90e4-4e7d-bd3f-c441f8c60738` | medium/2k | Category still life (tile 1:1 / banner 16:9) in the base style. | Generated placeholder (editorial) |

## Campaign banners

| Image | File(s) | Higgsfield job | Quality | Prompt / edit | Status |
| --- | --- | --- | --- | --- | --- |
| `campaign-harmattan-lace-week-16x9` | `public/images/campaigns/harmattan-lace-week-16x9.webp` | `56beafb4-88c8-47b9-930e-0d8c6d1a2ed7` | medium/2k | Dark, moody luxury banner with calm negative space for the headline. | Generated placeholder (editorial) |
| `campaign-harmattan-lace-week-4x5` | `public/images/campaigns/harmattan-lace-week-4x5.webp` | `be9ebff7-c5f1-4cbc-849b-2f41144bfa8f` | medium/2k | Dark, moody luxury banner with calm negative space for the headline. | Generated placeholder (editorial) |
| `campaign-december-ankara-drop-16x9` | `public/images/campaigns/december-ankara-drop-16x9.webp` | `38e888b5-ae28-4745-ace6-cd18708119b3` | medium/2k | Dark, moody luxury banner with calm negative space for the headline. | Generated placeholder (editorial) |
| `campaign-december-ankara-drop-4x5` | `public/images/campaigns/december-ankara-drop-4x5.webp` | `5bdedb6f-fa48-4efd-bf8d-16bb86ba16f5` | medium/2k | Dark, moody luxury banner with calm negative space for the headline. | Generated placeholder (editorial) |

## About page

| Image | File(s) | Higgsfield job | Quality | Prompt / edit | Status |
| --- | --- | --- | --- | --- | --- |
| `about-brand-story` | `public/images/about/brand-story-4x5-800.webp` | `a7b1bcd2-e612-4571-93c5-a4c66e58e196` | medium/2k | Close crop of a Nigerian woman's hands measuring ivory lace (face not shown). | Generated placeholder (editorial) |
| `about-brand-story-lace` | `public/images/about/brand-story-lace-1x1-600.webp` | (crop of `about-brand-story`) | n/a | Square lace close-up cut from the brand-story shot, below the tape and clear of the hands (`scripts/process_images.py`). | Generated placeholder (editorial) |
| `about-hero` | `public/images/about/about-hero-4x5-800.webp` | `41d5b67d-3dfe-4946-a70f-ea37a51e0bf4` | medium/2k | Boutique shelves of folded fabric bolts, no people, no signage. | Generated placeholder (editorial) |

## Products (demo catalogue)

| Image | File(s) | Higgsfield job | Quality | Prompt / edit | Status |
| --- | --- | --- | --- | --- | --- |
| `product-ivory-corded-lace-1` | `public/images/products/ivory-corded-lace-1-{400,800,1600}.webp` | `ffb92236-68b4-45de-9107-09e82fe06276` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-champagne-beaded-french-lace-1` | `public/images/products/champagne-beaded-french-lace-1-{400,800,1600}.webp` | `1a5c3865-d4ce-468f-914e-3093dc933c25` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-burgundy-guipure-lace-1` | `public/images/products/burgundy-guipure-lace-1-{400,800,1600}.webp` | `47741fb9-f54b-4349-98c7-f7b49751c7f0` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-emerald-sequin-tulle-lace-1` | `public/images/products/emerald-sequin-tulle-lace-1-{400,800,1600}.webp` | `a4fed3a1-8ba0-4c00-bc91-c76f1bf89fe6` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-sunburst-amber-ankara-1` | `public/images/products/sunburst-amber-ankara-1-{400,800,1600}.webp` | `0519fb4f-5d3c-4ca1-a689-3b0f164fae78` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-indigo-kola-nut-ankara-1` | `public/images/products/indigo-kola-nut-ankara-1-{400,800,1600}.webp` | `36626266-af24-4959-ba9a-6a20386efebe` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-terracotta-geometric-ankara-1` | `public/images/products/terracotta-geometric-ankara-1-{400,800,1600}.webp` | `37293dda-2c75-49cb-979b-3eea1b50f478` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-emerald-wax-print-ankara-1` | `public/images/products/emerald-wax-print-ankara-1-{400,800,1600}.webp` | `76810d10-ee61-4046-bcea-82718a114823` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-blush-silk-chiffon-1` | `public/images/products/blush-silk-chiffon-1-{400,800,1600}.webp` | `df697c82-89b3-462f-a56d-149ae0edd8ed` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-saffron-pleated-chiffon-1` | `public/images/products/saffron-pleated-chiffon-1-{400,800,1600}.webp` | `d9417b6c-dd49-412d-94da-60c53547c423` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-midnight-printed-chiffon-1` | `public/images/products/midnight-printed-chiffon-1-{400,800,1600}.webp` | `9130a590-6b56-4d7f-967e-1bdfad085f6f` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-sage-crinkle-chiffon-1` | `public/images/products/sage-crinkle-chiffon-1-{400,800,1600}.webp` | `d808be2c-820d-4f65-885b-6c261e849e59` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-natural-oat-linen-1` | `public/images/products/natural-oat-linen-1-{400,800,1600}.webp` | `e5b01ff8-80d7-43ae-8e0f-993bc39a01c7` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-ochre-washed-linen-1` | `public/images/products/ochre-washed-linen-1-{400,800,1600}.webp` | `34458a1b-c59a-4e3e-ae69-ce11c662e916` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-olive-stonewashed-linen-1` | `public/images/products/olive-stonewashed-linen-1-{400,800,1600}.webp` | `31f7b1e5-34c9-41bd-bace-bc25b950c88b` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-charcoal-cashmere-wool-blend-1` | `public/images/products/charcoal-cashmere-wool-blend-1-{400,800,1600}.webp` | `84b29e95-4148-4802-b062-ce1e1b56da8b` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-chalk-white-linen-1` | `public/images/products/chalk-white-linen-1-{400,800,1600}.webp` | `1b9f82d3-a801-48a2-bbef-d9593dce0c14` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-royal-blue-shadda-brocade-1` | `public/images/products/royal-blue-shadda-brocade-1-{400,800,1600}.webp` | `afa9ba48-70bf-4cdf-ae80-2f3694daa289` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-sand-senator-cotton-1` | `public/images/products/sand-senator-cotton-1-{400,800,1600}.webp` | `f1aab396-90db-4c81-8ac0-82e401169b10` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-cream-atiku-cotton-1` | `public/images/products/cream-atiku-cotton-1-{400,800,1600}.webp` | `094d6bfd-6abc-4b2c-a23f-02517033332e` | medium/2k | Catalogue shot: "a length of <fabric + exact colour> … folded neatly and draped over the edge of a simple off-white plinth" (see the product description in seed.sql). | **Placeholder: replace with real photo** |
| `product-ivory-corded-lace-2` | `public/images/products/ivory-corded-lace-2-{400,800,1600}.webp` | `d3bbfa80-daed-48c5-a4a2-ef79fc9664f9` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-champagne-beaded-french-lace-2` | `public/images/products/champagne-beaded-french-lace-2-{400,800,1600}.webp` | `d18bd04f-bd57-4533-9102-acc2cf941d6c` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-burgundy-guipure-lace-2` | `public/images/products/burgundy-guipure-lace-2-{400,800,1600}.webp` | `7c5bfb30-8eb6-464b-92a4-e87ad6efbb4e` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-emerald-sequin-tulle-lace-2` | `public/images/products/emerald-sequin-tulle-lace-2-{400,800,1600}.webp` | `56c5b2de-4708-458e-b265-23567347a0fe` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-sunburst-amber-ankara-2` | `public/images/products/sunburst-amber-ankara-2-{400,800,1600}.webp` | `348c67f2-018e-45b3-b9c3-44ce7c8310d5` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-indigo-kola-nut-ankara-2` | `public/images/products/indigo-kola-nut-ankara-2-{400,800,1600}.webp` | `c54a81cd-79d2-46c5-ae3c-597ebaa156f4` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-terracotta-geometric-ankara-2` | `public/images/products/terracotta-geometric-ankara-2-{400,800,1600}.webp` | `37524bb4-4a95-4b25-af13-f0f350c1a92f` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-emerald-wax-print-ankara-2` | `public/images/products/emerald-wax-print-ankara-2-{400,800,1600}.webp` | `3ac23273-d273-48f5-8764-c57cb9604a30` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-blush-silk-chiffon-2` | `public/images/products/blush-silk-chiffon-2-{400,800,1600}.webp` | `303a88b3-b20c-4fa4-beb8-bb776b54328d` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-saffron-pleated-chiffon-2` | `public/images/products/saffron-pleated-chiffon-2-{400,800,1600}.webp` | `89879927-3243-406c-acb3-fc1f9a705f0b` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-midnight-printed-chiffon-2` | `public/images/products/midnight-printed-chiffon-2-{400,800,1600}.webp` | `f965fe6c-26b1-497b-9d4a-2563c8de1ff2` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-sage-crinkle-chiffon-2` | `public/images/products/sage-crinkle-chiffon-2-{400,800,1600}.webp` | `03729922-0376-4a53-a518-71fbcd31bb3e` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-natural-oat-linen-2` | `public/images/products/natural-oat-linen-2-{400,800,1600}.webp` | `60a8ec84-cd44-48e4-85e4-26e7055c2c44` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-ochre-washed-linen-2` | `public/images/products/ochre-washed-linen-2-{400,800,1600}.webp` | `91b55305-0282-4630-9f0d-cca15e8cf934` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-olive-stonewashed-linen-2` | `public/images/products/olive-stonewashed-linen-2-{400,800,1600}.webp` | `6d33712f-5341-4441-b749-6f573aa1fd0e` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-chalk-white-linen-2` | `public/images/products/chalk-white-linen-2-{400,800,1600}.webp` | `bce38513-a91d-4675-aad1-7f5cab0986f2` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-charcoal-cashmere-wool-blend-2` | `public/images/products/charcoal-cashmere-wool-blend-2-{400,800,1600}.webp` | `a27257b2-a83b-4076-9a45-d2d8209b9aa5` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-royal-blue-shadda-brocade-2` | `public/images/products/royal-blue-shadda-brocade-2-{400,800,1600}.webp` | `d850fff1-fd0c-47d6-ae66-5d54676af51d` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-sand-senator-cotton-2` | `public/images/products/sand-senator-cotton-2-{400,800,1600}.webp` | `b3050a44-9e80-4376-8f6a-35ec36b229b1` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
| `product-cream-atiku-cotton-2` | `public/images/products/cream-atiku-cotton-2-{400,800,1600}.webp` | `dc4264ad-3576-42cc-bba2-7924862a58bb` | low/1k+ref | Macro texture close-up generated FROM the product's own cover (cover job as reference image): "same colour, pattern and material, unchanged". | **Placeholder: replace with real photo** |
