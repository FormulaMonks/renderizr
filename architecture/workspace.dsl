workspace "Renderizr" {
    description "Render static versions of Structurizr Diagrams"

    !adrs decisions
    !docs docs

    # Branding Renderizr reads (ADR 22)
    properties {
        "renderizr.logo" "docs/assets/logo.svg"
        "renderizr.logoAlt" "Renderizr"
        "renderizr.logoHref" "https://github.com/FormulaMonks/renderizr"
        "renderizr.font" "Inter"
        "renderizr.primaryColor" "#1168BD"
    }

    model {
        # Constants

        !include systems
        !include environments

        # Relationships
        !include relationships/_external.dsl
        !include relationships/_people.dsl
        !include relationships/_system.dsl
    }

    views {
        themes "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/default.json" "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/shapes.json" "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.5.0/themes/status.json"

        !const AUTHOR "Author: Andrés Zorro <andres.zorro@monks.com>"

        # The Mermaid server Structurizr names in image views' content
        properties {
            "mermaid.url" "https://mermaid.ink"
        }

        !include views

        styles {
            relationship "Relationship" {
                routing Orthogonal
                jump true
            }
        }
    }
}
