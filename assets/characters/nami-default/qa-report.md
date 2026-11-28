# NAMI Asset Pack v1.0 — Extraction & Visual QA Report

- **Source sheet:** `assets/source/nami-asset-pack-v1.png` (`1199 x 1312` px)
- **Output package:** `assets/characters/nami-default/` (Open Character Format `v1.0.0`, `rigVersion: nami-rig-v1`)
- **Total layers extracted / synthesized:** **73**
- **Summary:** 4 good prototype · 23 prototype OK · 46 low-res / priority replacement for M10

## Priority Replacements for Production Artwork (Milestone 10)

Because the reference sheet packs 14 panels into `1199x1312`, smaller facial/hand sprites are suitable for validating `Skeleton2D` + `Polygon2D`, blinking, eye tracking, and viseme swaps, but should be replaced with dedicated high-res PNGs (`>=256px` facial parts, `>=512px` torso/hair/legs) without touching the rig:

1. **Eyes (`eye_white_*`, `iris_*`, `pupil`, `eyelid_*`, `lash_*`, `brow_*`):** extracted at ~20–45px; replace with crisp vector/256px layers for sharp eye-tracking and smooth blink eyelids.
2. **Mouth Visemes (15 shapes):** extracted at ~35–55px; upgrade to clean 256px alpha sprites for M10 audio lip-sync.
3. **Hands (10 gestures):** extracted at ~40–65px; upgrade to 256px hand sprites with consistent wrist pivot alignment.
4. **Clean Eyeless Face (`face_clean.png`):** synthesized via OpenCV inpainting over `face_base.png`; replace with an artist-drawn eyeless base head in M10.
5. **Wardrobe Variations (`techwear`, `jacket`, `casual`, `raincoat`, `formal`):** panel 11 depicts full-body outfit thumbnails rather than separated torso/sleeve/pant layers; split into per-bone garments for full wardrobe swapping in M11.

## Extracted Layer Inventory

| Slot | File | Dimensions | Foreground px | QA Status | Notes |
| :--- | :--- | :--- | ---: | :--- | :--- |
| `head_base` | `textures/head/head_base.png` | `90x122` | 7128 | `prototype_ok` | Prototype resolution (90x122px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `face_base` | `textures/head/face_base.png` | `89x108` | 6581 | `prototype_ok` | Prototype resolution (89x108px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `ears_l` | `textures/head/ears_l.png` | `25x43` | 526 | `prototype_low_res` | Low resolution (25x43px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `ears_r` | `textures/head/ears_r.png` | `25x42` | 530 | `prototype_low_res` | Low resolution (25x42px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `neck` | `textures/head/neck.png` | `58x60` | 1523 | `prototype_ok` | Prototype resolution (58x60px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `face_clean` | `textures/head/face_clean.png` | `89x108` | 6581 | `prototype_ok` | OpenCV-inpainted eyeless face for independent eye/eyelid/brow animation; replace with hand-drawn base in M10. |
| `hair_back` | `textures/hair/hair_back.png` | `125x128` | 9648 | `good_prototype` | Clean prototype layer (125x128px). |
| `hair_mid` | `textures/hair/hair_mid.png` | `121x128` | 5884 | `good_prototype` | Clean prototype layer (121x128px). |
| `hair_front` | `textures/hair/hair_front.png` | `98x107` | 5038 | `prototype_ok` | Prototype resolution (98x107px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `hair_side_l` | `textures/hair/hair_side_l.png` | `29x128` | 1166 | `prototype_low_res` | Low resolution (29x128px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `hair_side_r` | `textures/hair/hair_side_r.png` | `26x127` | 993 | `prototype_low_res` | Low resolution (26x127px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `eye_white_l` | `textures/eyes/eye_white_l.png` | `47x25` | 180 | `prototype_low_res` | Low resolution (47x25px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `eye_white_r` | `textures/eyes/eye_white_r.png` | `47x24` | 199 | `prototype_low_res` | Low resolution (47x24px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `iris_l` | `textures/eyes/iris_l.png` | `32x33` | 524 | `prototype_low_res` | Low resolution (32x33px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `iris_r` | `textures/eyes/iris_r.png` | `34x33` | 530 | `prototype_low_res` | Low resolution (34x33px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `pupil` | `textures/eyes/pupil.png` | `38x14` | 193 | `prototype_low_res` | Low resolution (38x14px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `eyelid_up` | `textures/eyes/eyelid_up.png` | `49x18` | 244 | `prototype_low_res` | Low resolution (49x18px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `eyelid_down` | `textures/eyes/eyelid_down.png` | `49x18` | 250 | `prototype_low_res` | Low resolution (49x18px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `lash_l` | `textures/eyes/lash_l.png` | `46x17` | 176 | `prototype_low_res` | Low resolution (46x17px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `lash_r` | `textures/eyes/lash_r.png` | `46x17` | 184 | `prototype_low_res` | Low resolution (46x17px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `brow_l` | `textures/eyes/brow_l.png` | `70x18` | 229 | `prototype_low_res` | Low resolution (70x18px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `brow_r` | `textures/eyes/brow_r.png` | `73x18` | 245 | `prototype_low_res` | Low resolution (73x18px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_neutral` | `textures/mouth/mouth_neutral.png` | `50x23` | 437 | `prototype_low_res` | Low resolution (50x23px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_smile` | `textures/mouth/mouth_smile.png` | `49x24` | 520 | `prototype_low_res` | Low resolution (49x24px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_open` | `textures/mouth/mouth_open.png` | `43x31` | 687 | `prototype_low_res` | Low resolution (43x31px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_o` | `textures/mouth/mouth_o.png` | `30x31` | 485 | `prototype_low_res` | Low resolution (30x31px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_e` | `textures/mouth/mouth_e.png` | `41x23` | 442 | `prototype_low_res` | Low resolution (41x23px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_a` | `textures/mouth/mouth_a.png` | `46x23` | 457 | `prototype_low_res` | Low resolution (46x23px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_i` | `textures/mouth/mouth_i.png` | `52x24` | 563 | `prototype_low_res` | Low resolution (52x24px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_u` | `textures/mouth/mouth_u.png` | `43x23` | 448 | `prototype_low_res` | Low resolution (43x23px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_fv` | `textures/mouth/mouth_fv.png` | `37x28` | 479 | `prototype_low_res` | Low resolution (37x28px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_m` | `textures/mouth/mouth_m.png` | `40x12` | 131 | `prototype_low_res` | Low resolution (40x12px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_sad` | `textures/mouth/mouth_sad.png` | `46x11` | 115 | `prototype_low_res` | Low resolution (46x11px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_surprise` | `textures/mouth/mouth_surprise.png` | `33x35` | 637 | `prototype_low_res` | Low resolution (33x35px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_grin` | `textures/mouth/mouth_grin.png` | `50x25` | 544 | `prototype_low_res` | Low resolution (50x25px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_talk` | `textures/mouth/mouth_talk.png` | `45x27` | 572 | `prototype_low_res` | Low resolution (45x27px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `mouth_closed` | `textures/mouth/mouth_closed.png` | `42x13` | 140 | `prototype_low_res` | Low resolution (42x13px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `hand_relax_l` | `textures/hands/hand_relax_l.png` | `35x64` | 1295 | `prototype_low_res` | Low resolution (35x64px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `hand_relax_r` | `textures/hands/hand_relax_r.png` | `35x64` | 1284 | `prototype_low_res` | Low resolution (35x64px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `hand_open` | `textures/hands/hand_open.png` | `41x62` | 1426 | `prototype_low_res` | Low resolution (41x62px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `hand_point` | `textures/hands/hand_point.png` | `38x63` | 1178 | `prototype_low_res` | Low resolution (38x63px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `hand_v` | `textures/hands/hand_v.png` | `44x64` | 1403 | `prototype_low_res` | Low resolution (44x64px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `hand_fist` | `textures/hands/hand_fist.png` | `45x60` | 1304 | `prototype_low_res` | Low resolution (45x60px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `hand_hold` | `textures/hands/hand_hold.png` | `49x60` | 1417 | `prototype_ok` | Prototype resolution (49x60px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `hand_wave` | `textures/hands/hand_wave.png` | `57x66` | 1483 | `prototype_ok` | Prototype resolution (57x66px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `hand_ok` | `textures/hands/hand_ok.png` | `55x60` | 1246 | `prototype_ok` | Prototype resolution (55x60px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `hand_rock` | `textures/hands/hand_rock.png` | `47x65` | 1088 | `prototype_low_res` | Low resolution (47x65px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `arm_upper_l` | `textures/arms/arm_upper_l.png` | `61x141` | 4208 | `prototype_ok` | Prototype resolution (61x141px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `arm_upper_r` | `textures/arms/arm_upper_r.png` | `58x144` | 4261 | `prototype_ok` | Prototype resolution (58x144px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `arm_lower_l` | `textures/arms/arm_lower_l.png` | `45x132` | 3458 | `prototype_low_res` | Low resolution (45x132px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `arm_lower_r` | `textures/arms/arm_lower_r.png` | `45x132` | 3459 | `prototype_low_res` | Low resolution (45x132px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `torso_front` | `textures/body/torso_front.png` | `114x149` | 12873 | `good_prototype` | Clean prototype layer (114x149px). |
| `torso_back` | `textures/body/torso_back.png` | `118x150` | 12030 | `good_prototype` | Clean prototype layer (118x150px). |
| `torso_side_l` | `textures/body/torso_side_l.png` | `68x141` | 6546 | `prototype_ok` | Prototype resolution (68x141px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `torso_side_r` | `textures/body/torso_side_r.png` | `71x141` | 6576 | `prototype_ok` | Prototype resolution (71x141px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `pants` | `textures/clothes/pants.png` | `67x122` | 6281 | `prototype_ok` | Prototype resolution (67x122px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `pants_side` | `textures/clothes/pants_side.png` | `51x122` | 4775 | `prototype_ok` | Prototype resolution (51x122px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `pants_back` | `textures/clothes/pants_back.png` | `66x122` | 6466 | `prototype_ok` | Prototype resolution (66x122px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `shoes_l` | `textures/clothes/shoes_l.png` | `53x64` | 2317 | `prototype_ok` | Prototype resolution (53x64px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `shoes_r` | `textures/clothes/shoes_r.png` | `52x64` | 2305 | `prototype_ok` | Prototype resolution (52x64px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `leg_l` | `textures/clothes/leg_l.png` | `37x122` | 3585 | `prototype_low_res` | Split symmetrically from pants.png for independent Leg_L bone deformation. |
| `leg_r` | `textures/clothes/leg_r.png` | `38x122` | 3541 | `prototype_low_res` | Split symmetrically from pants.png for independent Leg_R bone deformation. |
| `headphone` | `textures/accessories/headphone.png` | `92x80` | 2191 | `prototype_ok` | Prototype resolution (92x80px); works well for Skeleton2D validation, upgrade to >=512px for production. |
| `strap` | `textures/accessories/strap.png` | `34x73` | 1550 | `prototype_low_res` | Low resolution (34x73px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `zipper` | `textures/accessories/zipper.png` | `29x82` | 1566 | `prototype_low_res` | Low resolution (29x82px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `barcode` | `textures/accessories/barcode.png` | `78x45` | 2808 | `prototype_low_res` | Low resolution (78x45px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `logo_nami` | `textures/accessories/logo_nami.png` | `63x21` | 838 | `prototype_low_res` | Low resolution (63x21px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `pocket` | `textures/accessories/pocket.png` | `47x60` | 2064 | `prototype_low_res` | Low resolution (47x60px) from compact sheet; usable for rig validation, replace with >=256px asset in M10. |
| `outfit_techwear` | `textures/wardrobe/techwear.png` | `74x118` | 6108 | `prototype_ok` | Wardrobe thumbnail extracted from panel 11 (prototype preview; split per-bone layers in M11). |
| `outfit_jacket` | `textures/wardrobe/jacket.png` | `73x118` | 5529 | `prototype_ok` | Wardrobe thumbnail extracted from panel 11 (prototype preview; split per-bone layers in M11). |
| `outfit_casual` | `textures/wardrobe/casual.png` | `69x118` | 5097 | `prototype_ok` | Wardrobe thumbnail extracted from panel 11 (prototype preview; split per-bone layers in M11). |
| `outfit_raincoat` | `textures/wardrobe/raincoat.png` | `71x118` | 6207 | `prototype_ok` | Wardrobe thumbnail extracted from panel 11 (prototype preview; split per-bone layers in M11). |
| `outfit_formal` | `textures/wardrobe/formal.png` | `74x117` | 6501 | `prototype_ok` | Wardrobe thumbnail extracted from panel 11 (prototype preview; split per-bone layers in M11). |
