workspace "Self-hosted provider style" "Prototype (#404): deployment views of self-hosted infrastructure." {

    model {
        x = softwareSystem "Online Store" {
            web = container "Storefront" "Serves the shop." "Node.js" "Application"
            api = container "Orders API" "Takes orders." "Java" "Application"
            worker = container "Fulfilment Worker" "Ships orders." "Python" "Application"
            db = container "Orders Database" "Stores orders." "PostgreSQL" "Database"
            agent = container "Log Agent" "Ships logs." "Vector" "Application"
        }
        web -> api "Places orders with" "HTTPS"
        api -> db "Reads from and writes to" "SQL"
        worker -> db "Reads from" "SQL"

        live = deploymentEnvironment "Live" {
            deploymentNode "Frankfurt data center" "" "" "Self-hosted - Data Center" {
                # Untagged: the technology names the kind.
                deploymentNode "DMZ" "" "DMZ" {
                    firewall = infrastructureNode "fw-edge" "" "" "Self-hosted - Firewall"
                    lb = infrastructureNode "lb-01" "" "" "Self-hosted - Load Balancer"
                    deploymentNode "web-01" "" "" "Self-hosted - Server" {
                        liveWeb = containerInstance web
                    }
                }
                deploymentNode "Internal" "" "" "Self-hosted - Internal Network" {
                    deploymentNode "Rack A3" "" "Rack" {
                        deploymentNode "app-01" "" "" "Self-hosted - Server" {
                            containerInstance api
                        }
                        deploymentNode "db-01" "" "" "Self-hosted - Server" {
                            containerInstance db
                        }
                        san = infrastructureNode "san-01" "" "" "Self-hosted - Storage"
                    }
                }
            }
            firewall -> lb "Forwards to" "HTTPS"
            lb -> liveWeb "Balances across" "HTTP"
        }

        nested = deploymentEnvironment "Nested" {
            deploymentNode "Head office" "" "" "Self-hosted - Office" {
                router = infrastructureNode "edge-router" "" "" "Self-hosted - Router"
                deploymentNode "Server room" "" "" "Self-hosted - Server Room" {
                    deploymentNode "Management" "" "" "Self-hosted - Management Network" {
                        switch = infrastructureNode "core-switch" "" "" "Self-hosted - Switch"
                    }
                    deploymentNode "Rack 1" "" "" "Self-hosted - Rack" {
                        deploymentNode "esx-01" "" "" "Self-hosted - Server" {
                            deploymentNode "jobs-vm" "" "" "Self-hosted - Virtual Machine" {
                                containerInstance worker
                            }
                            deploymentNode "logs-vm" "" "" "Self-hosted - Virtual Machine" {
                                containerInstance agent
                            }
                        }
                        deploymentNode "Postgres cluster" "" "" "Self-hosted - Cluster" {
                            deploymentNode "pg-01" "" "" "Self-hosted - Server" {
                                nDb = containerInstance db
                            }
                            deploymentNode "pg-02" "" "" "Self-hosted - Server" {
                                containerInstance db
                            }
                        }
                    }
                }
            }
            deploymentNode "AWS" "" "" "Amazon Web Services - Cloud" {
                deploymentNode "EU (Frankfurt)" "" "" "Amazon Web Services - Region" {
                    deploymentNode "vpc-store" "" "" "Amazon Web Services - VPC Virtual private cloud VPC" {
                        vpn = infrastructureNode "Site-to-Site VPN" "" "" "Amazon Web Services - Site to Site VPN"
                        deploymentNode "Private subnet" "" "" "Amazon Web Services - VPC subnet private" {
                            deploymentNode "Amazon EC2" "" "" "Amazon Web Services - EC2" {
                                containerInstance api
                            }
                        }
                    }
                }
            }
            router -> vpn "Connects to" "IPsec"
            router -> switch "Uplinks to"
        }
    }

    views {
        deployment x live "SelfHostedDeployment" "A simple self-hosted deployment." {
            include *
            autoLayout lr
            properties {
                renderizr.style self-hosted
            }
        }
        deployment x nested "SelfHostedNested" "Every self-hosted group kind, with a head office linked to an AWS region over a VPN." {
            include *
            autoLayout lr
            properties {
                renderizr.style "self-hosted, aws"
            }
        }
        styles {
            element "Application" {
                shape RoundedBox
            }
            element "Database" {
                shape Cylinder
            }
            # No Structurizr theme covers self-hosted infrastructure, so its
            # kinds take icons from Tabler Icons (MIT).
            element "Self-hosted - Server" {
                icon https://cdn.jsdelivr.net/npm/@tabler/icons@3.59.0/icons/outline/server.svg
            }
            element "Self-hosted - Virtual Machine" {
                icon https://cdn.jsdelivr.net/npm/@tabler/icons@3.59.0/icons/outline/server-2.svg
            }
            element "Self-hosted - Firewall" {
                icon https://cdn.jsdelivr.net/npm/@tabler/icons@3.59.0/icons/outline/wall.svg
            }
            element "Self-hosted - Load Balancer" {
                icon https://cdn.jsdelivr.net/npm/@tabler/icons@3.59.0/icons/outline/load-balancer.svg
            }
            element "Self-hosted - Storage" {
                icon https://cdn.jsdelivr.net/npm/@tabler/icons@3.59.0/icons/outline/stack-2.svg
            }
            element "Self-hosted - Router" {
                icon https://cdn.jsdelivr.net/npm/@tabler/icons@3.59.0/icons/outline/router.svg
            }
            element "Self-hosted - Switch" {
                icon https://cdn.jsdelivr.net/npm/@tabler/icons@3.59.0/icons/outline/network.svg
            }
            element "Self-hosted - Data Center" {
                icon https://cdn.jsdelivr.net/npm/@tabler/icons@3.59.0/icons/outline/building.svg
            }
            element "Self-hosted - Office" {
                icon https://cdn.jsdelivr.net/npm/@tabler/icons@3.59.0/icons/outline/building.svg
            }
        }
        theme https://raw.githubusercontent.com/structurizr/themes/refs/heads/master/amazon-web-services-2023.01.31/theme.json
    }
}
