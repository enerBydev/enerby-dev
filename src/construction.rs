//! Portada de obra — modo mantenimiento.
//!
//! Se activa con la feature `construction`, que sustituye el router entero por esta
//! pantalla (ver `main.rs`). Sirve para que enerby.dev muestre algo digno mientras dura
//! la reconstrucción v2.
//!
//! Rediseñada el 2026-08-22 (F03-T6). La anterior era el catálogo completo de lo que el
//! brand kit prohíbe: texto con `glitch`, resplandor de neón, línea de escaneo, puntos
//! pulsantes y esquinas en morado `#9D00FF`. Aquí no hay ninguno de los cuatro colores
//! fuera del kit, ni un efecto que el kit no admita.
//!
//! El CSS va en un bloque propio en vez de en `input.css` a propósito: estas reglas sólo
//! existen bajo la feature `construction` y desaparecen con ella. Meterlas en la hoja
//! principal las dejaría viajando en el bundle para siempre.

use dioxus::prelude::*;

/// Wordmark del kit, ya convertido a trazados. El SVG original usa `<text>` con URW
/// Gothic, que en un navegador caería a otra fuente; trazado es exacto en todas partes.
const WORDMARK: Asset = asset!("/assets/brand/wordmark-duotone.svg");

const CSS_OBRA: &str = r#"
.obra {
    --ink: #050809;
    --aqua: #00FFFF;
    --light: #E9FFFF;
    --muted: #789293;
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    place-items: center;
    background: var(--ink);
    color: var(--light);
    overflow: hidden;
}

/* La retícula de 38 px de los banners `protocol`, a su opacidad exacta. */
.obra-reticula {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background-image:
        linear-gradient(to right, var(--aqua) 1px, transparent 1px),
        linear-gradient(to bottom, var(--aqua) 1px, transparent 1px);
    background-size: 38px 38px;
    opacity: 0.055;
    -webkit-mask-image: radial-gradient(ellipse 110% 80% at 50% 45%, #000 0%, transparent 75%);
    mask-image: radial-gradient(ellipse 110% 80% at 50% 45%, #000 0%, transparent 75%);
}

/* Las dos reglas verticales del banner `protocol`, en sus mismas posiciones. */
.obra-riel {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--aqua);
    opacity: 0.10;
    pointer-events: none;
}
.obra-riel-i { left: 16%; }
.obra-riel-d { left: 84%; }
@media (max-width: 900px) { .obra-riel { display: none; } }

.obra-centro {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.75rem;
    padding: 1.5rem;
    text-align: center;
}

.obra-glifo {
    width: clamp(76px, 11vw, 116px);
    height: auto;
    color: var(--aqua);
}
.obra-glifo path { fill: none; stroke: currentColor; stroke-linecap: round; stroke-linejoin: round; }
.obra-corchete { stroke-width: 5; }
.obra-equis { stroke-width: 13; }

.obra-wordmark {
    width: clamp(200px, 34vw, 340px);
    height: auto;
    display: block;
}

.obra-token {
    font-family: "JetBrains Mono", "DejaVu Sans Mono", ui-monospace, monospace;
    font-size: clamp(0.8rem, 1.7vw, 0.95rem);
    letter-spacing: 0.06em;
    color: var(--aqua);
    margin: 0;
}

.obra-estado {
    font-family: "JetBrains Mono", "DejaVu Sans Mono", ui-monospace, monospace;
    font-size: 0.8125rem;
    color: var(--light);
    letter-spacing: 0.02em;
    margin: 0;
    padding: 0.55rem 1.1rem;
    border: 1px solid rgba(0, 255, 255, 0.14);
}

.obra-lema {
    font-family: "JetBrains Mono", "DejaVu Sans Mono", ui-monospace, monospace;
    font-size: 0.78rem;
    color: var(--muted);
    margin: 0;
}

.obra-sello {
    position: absolute;
    font-family: "JetBrains Mono", "DejaVu Sans Mono", ui-monospace, monospace;
    font-size: 0.72rem;
    letter-spacing: 0.05em;
    color: var(--muted);
}
.obra-sello-si { top: clamp(1rem, 4vw, 2.5rem); left: clamp(1rem, 4vw, 2.5rem); }
.obra-sello-id { bottom: clamp(1rem, 4vw, 2.5rem); right: clamp(1rem, 4vw, 2.5rem); color: var(--aqua); }

/* ── El ritual de apertura ────────────────────────────────────────────────────
   Los corchetes se trazan, la X golpea, y lo demás resuelve. Corte duro, sin
   fundidos: es la gramática del kit, no un efecto. */
@keyframes obra-trazo { from { stroke-dashoffset: 260; } to { stroke-dashoffset: 0; } }
@keyframes obra-golpe { from { opacity: 0; transform: scale(1.3); } to { opacity: 1; transform: scale(1); } }
@keyframes obra-sube  { from { opacity: 0; transform: translateY(9px); } to { opacity: 1; transform: translateY(0); } }

.obra-corchete { stroke-dasharray: 260; animation: obra-trazo 0.5s cubic-bezier(.7,0,.2,1) both; }
.obra-equis { transform-origin: 66px 58px; animation: obra-golpe 0.22s cubic-bezier(.9,0,.1,1) 0.46s both; }
.obra-wordmark { animation: obra-sube 0.4s ease-out 0.68s both; }
.obra-token    { animation: obra-sube 0.4s ease-out 0.76s both; }
.obra-estado   { animation: obra-sube 0.4s ease-out 0.84s both; }
.obra-lema     { animation: obra-sube 0.4s ease-out 0.92s both; }

@media (prefers-reduced-motion: reduce) {
    .obra-corchete, .obra-equis, .obra-wordmark, .obra-token, .obra-estado, .obra-lema {
        animation: none;
    }
    .obra-corchete { stroke-dashoffset: 0; }
}
"#;

/// Pantalla de obra a pantalla completa.
#[component]
pub fn ConstructionOverlay() -> Element {
    rsx! {
        style { dangerous_inner_html: CSS_OBRA }

        div { class: "obra",
            div { class: "obra-reticula" }
            div { class: "obra-riel obra-riel-i" }
            div { class: "obra-riel obra-riel-d" }

            span { class: "obra-sello obra-sello-si", "identity://enerby" }

            div { class: "obra-centro",
                // El símbolo: proporciones del kit sin tocar — corchete 5, equis 13.
                svg {
                    class: "obra-glifo",
                    view_box: "0 0 132 132",
                    role: "img",
                    "aria-label": "enerby",
                    path {
                        class: "obra-corchete",
                        d: "M31 15H18V101H31 M101 15H114V101H101",
                    }
                    path {
                        class: "obra-equis",
                        d: "M46 36L86 80 M86 36L46 80",
                    }
                }

                img { class: "obra-wordmark", src: WORDMARK, alt: "enerby" }

                p { class: "obra-token", "[x] / dev" }

                p { class: "obra-estado", "reconstrucción en curso" }

                p { class: "obra-lema", "la incógnita encapsulada." }
            }

            span { class: "obra-sello obra-sello-id", "enerby.dev" }
        }
    }
}
