//! Routes Module - Dioxus Router Configuration
//! Defines all application routes with cyberpunk portfolio structure

use dioxus::prelude::*;

use crate::layouts::root::RootLayout;
use crate::pages::{
    about::AboutPage,
    blog::{BlogPage, BlogPostPage},
    contact::ContactPage,
    home::HomePage,
    not_found::NotFoundPage,
    projects::{ProjectDetailPage, ProjectsPage},
};

/// Main application routes
// El sufijo `Page` repetido en todas las variantes es lo que clippy señala, y tiene
// razón. No se renombra aquí porque F05 sustituye este enum entero por las rutas de la
// antología (/protocol, /signal, /archive, /:mode/:slug, /x): renombrar ahora sería
// tocar cada punto de uso para borrarlo dos fases después. (2026-08-22)
#[allow(clippy::enum_variant_names)]
#[derive(Clone, Routable, Debug, PartialEq)]
#[rustfmt::skip]
pub enum Route {
    // All routes wrapped in RootLayout
    #[layout(RootLayout)]
        // Home page
        #[route("/")]
        HomePage {},
        
        // About page
        #[route("/about")]
        AboutPage {},
        
        // Projects section
        #[route("/projects")]
        ProjectsPage {},
        
        #[route("/projects/:slug")]
        ProjectDetailPage { slug: String },
        
        // Blog section
        #[route("/blog")]
        BlogPage {},
        
        #[route("/blog/:slug")]
        BlogPostPage { slug: String },
        
        // Contact page
        #[route("/contact")]
        ContactPage {},
    #[end_layout]
    
    // 404 Not Found (outside layout)
    #[route("/:..route")]
    NotFoundPage { route: Vec<String> },
}
