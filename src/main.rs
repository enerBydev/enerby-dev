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
