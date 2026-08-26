//! enerby.dev - Main Application Entry Point
//! A Cyberpunk-styled Portfolio built with Dioxus & Rust

// EXENCIÓN TEMPORAL — añadida el 2026-08-22, se retira en F06-T8 (ver PLAN.md).
//
// La v1 se está demoliendo por fases. Al activar `-D warnings` aparecieron 155 avisos,
// de los que ~120 son `dead_code` en archivos que las fases 03 a 06 reescriben enteros
// (components/projects.rs, seo.rs, config.rs). Purgarlos uno a uno ahora sería trabajo
// tirado: el mismo error que se evitó al arreglar markdown_loader.rs DESPUÉS de
// actualizar las dependencias en vez de antes.
//
// Es la ÚNICA categoría exenta. Todo lo demás sigue en `-D warnings`, así que un bug
// real sigue tumbando el gate. Los módulos que ya no tenían futuro (theme/, data.rs,
// github_cache.rs) no están exentos: están borrados.
//
// F06-T8 quita esta línea y su criterio de aceptación es que clippy salga 0 sin ella.
#![allow(dead_code)]

use dioxus::prelude::*;

// Module declarations
mod components;
mod config;
mod i18n;
mod layouts;
mod pages;
mod routes;
mod utils;

#[cfg(test)]
mod tests;

// Construction overlay — remove "construction" from default features in Cargo.toml to disable
#[cfg(feature = "construction")]
mod construction;

// Prerenderizado estático: build nativo, no entra en el bundle de WASM.
#[cfg(feature = "prerender")]
mod prerender;

// Re-exports
#[cfg(not(feature = "construction"))]
use routes::Route;

// Assets
// Los iconos salen del símbolo [x] del kit: glifo aqua sobre System Ink, que se lee
// igual en una pestaña clara y en una oscura. Generados el 2026-08-26 (F03-T3).
const FAVICON: Asset = asset!("/assets/favicon.ico");
const ICONO_APPLE: Asset = asset!("/assets/icons/icon-180.png");
const TAILWIND_CSS: Asset = asset!("/assets/tailwind.css");

// Fuentes autoalojadas (F04-T1/T2). Van por asset!() y no por url() dentro del CSS
// porque dx NO copia los archivos referenciados desde dentro de una hoja de estilos:
// medido el 2026-08-26, el @font-face sobrevivia al build y apuntaba a un 404. Asi dx
// los copia, les pone hash de contenido, y la cabecera immutable de _headers es correcta.
const JOST_400: Asset = asset!("/assets/fonts/jost-400.woff2");
const JOST_500: Asset = asset!("/assets/fonts/jost-500.woff2");
const JBMONO_400: Asset = asset!("/assets/fonts/jbmono-400.woff2");

/// Reglas @font-face con las rutas ya hasheadas por dx.
///
/// TRES archivos, no cuatro. El kit enfatiza con COLOR, no con grosor — su propio
/// wordmark separa `ener` de `by` por color. Pero el RSX de la v1 todavia pide
/// font-bold en 34 sitios, font-semibold en 6 y font-medium en 5, y sin un peso que
/// los sirva el navegador falsifica la negrita, que en una geometrica se nota. Por eso
/// el peso 500 cubre el rango 500-900. Cuando F06 reescriba el RSX, jost-500 se puede
/// retirar y quedarian 25 KB.
fn css_fuentes() -> String {
    format!(
        r#"@font-face{{font-family:"Jost";src:url({JOST_400}) format("woff2");font-weight:100 400;font-style:normal;font-display:swap}}
@font-face{{font-family:"Jost";src:url({JOST_500}) format("woff2");font-weight:500 900;font-style:normal;font-display:swap}}
@font-face{{font-family:"JetBrains Mono";src:url({JBMONO_400}) format("woff2");font-weight:100 900;font-style:normal;font-display:swap}}"#
    )
}

#[cfg(not(feature = "prerender"))]
fn main() {
    dioxus::launch(App);
}

/// Punto de entrada del prerenderizado: `cargo run --features prerender -- <salida>`
#[cfg(feature = "prerender")]
fn main() {
    let mut args = std::env::args().skip(1);
    let plantilla = args
        .next()
        .unwrap_or_else(|| "target/dx/enerby_dev/release/web/public/index.html".into());
    let salida = args.next().unwrap_or_else(|| "dist-ssg".into());
    if let Err(e) = prerender::generar(&plantilla, &salida) {
        eprintln!("prerender falló: {e}");
        std::process::exit(1);
    }
}

/// Main application component
#[component]
#[cfg(feature = "construction")]
fn App() -> Element {
    rsx! {
        document::Link { rel: "icon", href: FAVICON }
        document::Link { rel: "apple-touch-icon", href: ICONO_APPLE }
        document::Meta { name: "theme-color", content: "#050809" }
        document::Style { {css_fuentes()} }
        document::Stylesheet { href: TAILWIND_CSS }
        document::Title { "{config::SITE.title}" }
        document::Meta {
            name: "description",
            content: "{config::SITE.description}"
        }
        document::Meta {
            name: "viewport",
            content: "width=device-width, initial-scale=1.0"
        }

        construction::ConstructionOverlay {}
    }
}

/// Main application component with router
#[component]
#[cfg(not(feature = "construction"))]
fn App() -> Element {
    rsx! {
        document::Link { rel: "icon", href: FAVICON }
        document::Link { rel: "apple-touch-icon", href: ICONO_APPLE }
        document::Meta { name: "theme-color", content: "#050809" }
        document::Style { {css_fuentes()} }
        document::Stylesheet { href: TAILWIND_CSS }
        document::Title { "{config::SITE.title}" }
        document::Meta {
            name: "description",
            content: "{config::SITE.description}"
        }
        document::Meta {
            name: "viewport",
            content: "width=device-width, initial-scale=1.0"
        }

        Router::<Route> {}
    }
}
