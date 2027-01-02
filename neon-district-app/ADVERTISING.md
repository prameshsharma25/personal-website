# Digital city advertising

Neon Mile mixes tall fashion posters, wide product campaigns and ribbon displays
with the live CITYWIRE streetcast. Eight fictional campaigns use short copy,
distinct palettes and typography: ASTER weatherwear, SOL soda, BABA'S kitchen,
VANTA headphones, KITSUNE ramen, VOID RADIO, CITY LOOP and CIVIC RESERVE. Four
original photographic images give the products and model tangible detail. See
[the artwork files and generation prompts](assets/advertising/README.md).

![Actual Neon Mile street view](previews/advertising/neon-mile.png)

## Screens and signs

Twenty-two advertising displays have matte LED cabinets, support brackets or
posts, weather caps and thin edges. Tall and wide screens alternate along Media
Row. Four 23×44-meter portrait screens wrap the Octant tower; their dimensions
fit its structure, and floor trim stays behind the cabinets. Campaign cuts happen every 19–28 simulation seconds, with
district-specific playlists. Small static pixel rows and panel seams replace
the prototype's moving glitches, scan beams and glowing advertisement borders.

Forty-eight physical ad faces cover the blank pink media panels on the Blender
Neon Mile towers. They use the same architecture chunk and three LOD lifetimes,
with shared instanced geometry and campaign materials. The original narrow
facade accents remain, at lower emission. Automatic building-name boards are
replaced by [physical storefronts](STOREFRONTS.md): wall lettering, canopies,
windows, door furniture and mounted emblems. Functional municipal and transit
signs use cream backgrounds. The live news content and presenter remain intact.

![Octant tower screens from the street](previews/advertising/octant.png)

## Digital glow

Advertising screens, facade panels, functional signboards and public news
displays now have a soft LED halo. Its colour follows each campaign when an ad
changes; retained signs and news use their own accent. Architectural storefronts
use luminous lettering and trim instead of a rectangular halo. The photograph is
slightly brighter, while the halo's transparent centre preserves text and
product detail. Foreground buildings occlude it and the grapple ignores it.

![Campaign-coloured glow in the running city](previews/advertising/digital-glow.png)

The effect shares one 256×256 mask (256 KiB of base RGBA storage), one quad and
cached tint materials. Each visible normal display adds one transparent draw;
facade glow adds two instanced draws per nearby/middle LOD batch. The distant
LOD keeps the lit picture without a halo. No shadow light, extra image download,
full-screen render pass or animated texture upload is added.

## Rendering budget

Four WebP downloads total 308 KiB. Eight campaigns are baked once into four
formats: 1024×512 landscape, 512×1024 portrait, 640×640 square and 1024×256 ribbon.
The finite library contains 32 shared materials/maps, with 52.5 MiB of base RGBA
canvas storage. This is not compressed GPU memory: uploaded maps also need
mipmaps, and the browser retains source image/canvas storage. Remaining sign maps
are cached by wording, accent and aspect ratio; the current city uses 45 maps,
25.5 MiB of base RGBA storage, down from 62 maps / 35.3 MiB. The new architectural
lettering shares a separate 4 MiB atlas for all 55 fronts and the armory mark.
There is no per-building copy of a campaign.

Campaign rotation selects an existing material. It does not redraw a canvas,
allocate a map or mark a texture dirty. A map uploads when first used; later
campaign changes reuse it. Visibility, distance, interior and pause gates stop
offscreen scheduling. News retains its existing maximum of one layout upload
per frame. Ads add no dynamic light, video decoder or per-frame effect. The
facade panels add two instanced draws per visible Neon tower batch/LOD.

## Validation

The glow checks compare GPU pixels with the halo on/off and with two campaign
tints. Both backends show the exterior glow, unchanged central artwork and
complete occlusion behind an opaque foreground panel. Halo raycasts return no
hits. Full-city campaign cycles retain the same glow maps, materials and
instance counts.

The browser checks read actual GPU pixels to distinguish the blue fashion and
orange drink campaigns, render every format through repeated material changes,
and check resource reuse on the default backend and forced WebGL. City checks
watch a full longest campaign interval, verify all four images and 48 facade
faces, bound texture counts/uploads, and check hidden and paused behavior.
Existing CITYWIRE checks cover live headline, voice and cached presenter poses.

The screenshot above comes from the running game on local WebGPU; it is not
concept art. Local backend checks do not substitute for broader Windows or
hardware testing. CI compatibility results are tracked separately on the PR.

Four advertising browser cases and five existing CITYWIRE browser cases pass
on local macOS Chromium, including WebGPU and forced WebGL. Sixteen related
asset, performance and presenter unit checks pass. The production build and
typecheck pass; lint retains the existing unrelated PortfolioTransactions
warning. The final four advertising cases also pass after the tower trim and
four-sided visibility bounds adjustment.

The refreshed standalone archive also passes its Chromium smoke check: all
four images load, 22 street displays and 48 facade panels are present, and
movement, driving, metro, combat, broadcasts, recovery and underground
purchasing still work without browser errors. Localhost port 3817 serves the
rebuilt HTML and byte-identical campaign files.
