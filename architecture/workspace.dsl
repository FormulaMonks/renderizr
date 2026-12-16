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
        # The release whose hosted themes the views use. release-please bumps it
        # on each release pull request, and release.yml then runs
        # `pnpm architecture:themes` to carry it into workspace.json.
        # x-release-please-start-version
        !const VERSION "3.5.0"
        # x-release-please-end
        # Where that release's hosted themes live (ADR 33).
        !const THEME_BASE_URL "https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v${VERSION}/themes"
        themes "${THEME_BASE_URL}/default.json" "${THEME_BASE_URL}/shapes.json" "${THEME_BASE_URL}/status.json"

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
