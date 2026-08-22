//! Prerenderizado estático (SSG) — F02-T3, plan B.
//!
//! POR QUÉ NO `dx build --ssg` (plan A): ese flag pre-renderiza «todas las rutas que
//! devuelva el endpoint `/static_routes` de la app», lo que exige un build de servidor
//! fullstack. Y aunque lo tuviera, la implementación por defecto de
//! `Routable::static_routes()` **descarta toda ruta con segmento dinámico**
//! (dioxus-router 0.7.10, routable.rs:847: `_ => return None`), así que `/blog/:slug`
//! nunca entraría. Este sitio no necesita servidor para nada más, así que meter axum y
//! fullstack sólo para conseguir un endpoint que enumera rutas es pagar mucho por poco.
//!
//! QUÉ HACE ESTO: monta la app en un VirtualDom nativo, una vez por ruta, inyectando
//! una `MemoryHistory` con esa ruta para que el Router resuelva la página correcta, y
//! escribe el HTML resultante. `dioxus_history::history()` resuelve por contexto
//! (try_consume_context), así que basta con proveerlo por encima del Router.
//!
//! La lista de rutas la controlamos entera: las estáticas salen del propio enum y las
//! dinámicas del contenido embebido, que se conoce en tiempo de compilación.

use dioxus::prelude::*;
use dioxus_history::{History, MemoryHistory};
use std::path::Path;
use std::rc::Rc;

use crate::routes::Route;

/// Envuelve la app fijando la ruta a renderizar.
#[component]
fn RaizEnRuta(ruta: String) -> Element {
    provide_context(Rc::new(MemoryHistory::with_initial_path(ruta)) as Rc<dyn History>);
    rsx! {
        Router::<Route> {}
    }
}

/// Todas las rutas que deben existir como archivo HTML.
fn rutas() -> Vec<String> {
    let mut v: Vec<String> = Route::static_routes()
        .iter()
        .map(|r| r.to_string())
        .collect();

    // Las dinámicas, desde el contenido embebido. Esto es lo que `--ssg` no puede hacer.
    for post in crate::utils::markdown_loader::consolidate_posts_by_canonical_slug() {
        v.push(format!("/blog/{}", post.canonical_slug));
    }

    v.sort();
    v.dedup();
    v
}

/// Renderiza cada ruta a `<salida>/<ruta>/index.html`.
///
/// `plantilla` debe ser el `index.html` que **genera dx**, no el del repo: dx inyecta
/// ahí los enlaces a los assets con su hash. Usar el fuente produciría páginas sin CSS
/// ni WASM.
pub fn generar(plantilla_ruta: &str, salida: &str) -> std::io::Result<()> {
    let plantilla = std::fs::read_to_string(plantilla_ruta)?;
    let rutas = rutas();
    println!("prerender: {} rutas -> {salida}/", rutas.len());

    for ruta in &rutas {
        let mut dom =
            VirtualDom::new_with_props(RaizEnRuta, RaizEnRutaProps { ruta: ruta.clone() });
        dom.rebuild_in_place();
        let cuerpo = dioxus_ssr::render(&dom);

        // El index.html de dx trae `<div id="main">` vacío; se rellena con lo renderizado.
        let html = plantilla.replacen(
            r#"<div id="main">"#,
            &format!(r#"<div id="main">{cuerpo}"#),
            1,
        );

        let destino = if ruta == "/" {
            format!("{salida}/index.html")
        } else {
            format!("{salida}{ruta}/index.html")
        };
        if let Some(dir) = Path::new(&destino).parent() {
            std::fs::create_dir_all(dir)?;
        }
        std::fs::write(&destino, html)?;
        println!("  {ruta:<48} {} bytes", cuerpo.len());
    }
    Ok(())
}
