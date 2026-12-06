# DESIGN.md — kala.id

## Design Read
Reading this as: Transactional outdoor gear rental booking form and operations backoffice for East Java mountain hikers and kala.id staff (Sidoarjo & Penanggungan-Arjuno-Welirang-Bromo corridor), in an editorial **Light Frosted Mist Glassmorphism** aesthetic, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

## Owner Direction & Rule Override (R-37)
- **Glassmorphism Override (R-10):** Explicitly requested and confirmed by the product owner ("Terapkan gaya kaca menyeluruh di panel form, kartu, header & modal (override R-10)" + "Light Frosted Mist"). Frosted glass (`backdrop-filter: blur()`) is applied across the header, form section panels, option/product cards, sticky checkout bar, and modals, using multi-tier translucency and specular white rim highlights to preserve clear foreground/background hierarchy.

## Brand Identity
- **Brand:** `kala.id` — *"Alat Bersih, Momen Tenang"*
- **Logo Asset:** `public/images/logo-kala.png` (white line-art mountain & clock hand with `#FF5102` sun/beacon dot, rendered inside `#161B20` volcanic slate badge).
- **QRIS Asset:** `public/images/qris-kala.jpg` (official GPN QRIS standard image).

## Color System (R-29: 3 Core + 1 Accent + Neutrals)
- **Alpine Mist Base (Core 1):** `#DCE5DF` -> `#E6ECE8` -> `#D5E0D9` cool mountain morning mist with subtle sage-pine (`#244A36`) and slate (`#3B5260`) depth layers plus bespoke topographic contour lines behind the glass.
- **Volcanic Slate (Core 2):** `#161B20` (deep charcoal anchor for brand mark, primary buttons, active selections, and `#111827` primary ink — 11.82:1+ contrast).
- **Alpine Pine (Core 3):** `#1D3D2C` / `#244A36` (verified/ready/free-delivery status).
- **Trail Vermilion (1 Deliberate Accent):** `#C83700` / `#9E2B00` (derived from logo dot `#FF5102`, tuned for >= 4.8:1 contrast on frosted glass).

## Typography (R-06)
- **Primary Typeface:** `Plus Jakarta Sans` with `tabular-nums` for Rupiah prices, hours, and durations.
- **Code/Reference Typeface:** `IBM Plex Mono` strictly for physical asset codes and order IDs.
