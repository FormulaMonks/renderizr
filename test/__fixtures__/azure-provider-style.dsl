workspace "Microsoft Azure provider style" "Prototype (#400): deployment views in Microsoft Azure's style." {

    model {
        user = person "Customer"
        x = softwareSystem "Online Store" {
            web = container "Storefront" "Serves the shop." "Node.js" "Application"
            api = container "Orders API" "Takes orders." "C#" "Application"
            worker = container "Fulfilment Worker" "Ships orders." "Python" "Application"
            db = container "Orders Database" "Stores orders." "Azure SQL" "Database"
            cache = container "Session Cache" "Keeps sessions." "Redis" "Database"
            files = container "Product Images" "Holds images." "" "Database"
            topic = container "Order Events" "Carries order events." "" "Queue"
            erp = container "ERP" "Books invoices." "SAP" "Application"
        }
        user -> web "Browses" "HTTPS"
        web -> api "Places orders with" "HTTPS"
        web -> files "Loads images from" "HTTPS"
        web -> cache "Reads sessions from" "RESP"
        api -> db "Reads from and writes to" "SQL"
        api -> topic "Publishes to"
        worker -> topic "Subscribes to"
        worker -> erp "Books invoices in" "HTTPS"

        live = deploymentEnvironment "Live" {
            deploymentNode "Microsoft Azure" "" "" "Microsoft Azure - Microsoft Azure" {
                deploymentNode "Production" "" "" "Microsoft Azure - Subscriptions" {
                    dns = infrastructureNode "Azure DNS" "" "" "Microsoft Azure - DNS Zones"
                    fd = infrastructureNode "Front Door" "" "" "Microsoft Azure - Front Door and CDN Profiles"
                    deploymentNode "rg-store-prod" "" "" "Microsoft Azure - Resource Groups" {
                        deploymentNode "East US 2" "" "" "Microsoft Azure - Region" {
                            deploymentNode "vnet-store" "" "" "Microsoft Azure - Virtual Networks" {
                                deploymentNode "snet-app" "" "" "Microsoft Azure - Subnet" {
                                    deploymentNode "App Service" "" "" "Microsoft Azure - App Services" {
                                        liveWeb = containerInstance web
                                    }
                                    deploymentNode "App Service " "" "" "Microsoft Azure - App Services" {
                                        liveApi = containerInstance api
                                    }
                                }
                                deploymentNode "snet-data" "" "" "Microsoft Azure - Subnet" {
                                    deploymentNode "SQL Database" "" "" "Microsoft Azure - SQL Database" {
                                        liveDb = containerInstance db
                                    }
                                }
                            }
                            deploymentNode "Storage account" "" "" "Microsoft Azure - Storage Accounts" {
                                containerInstance files
                            }
                        }
                    }
                }
            }
            dns -> fd "Resolves to"
            fd -> liveWeb "Forwards to" "HTTPS"
        }

        nested = deploymentEnvironment "Nested" {
            deploymentNode "Microsoft Azure" "" "" "Microsoft Azure - Microsoft Azure" {
                deploymentNode "Contoso" "" "" "Microsoft Azure - Management Groups" {
                    deploymentNode "Production" "" "" "Microsoft Azure - Subscriptions" {
                        deploymentNode "rg-store-prod" "" "" "Microsoft Azure - Resource Groups" {
                            deploymentNode "East US 2" "" "" "Microsoft Azure - Region" {
                                deploymentNode "vnet-store" "" "" "Microsoft Azure - Virtual Networks" {
                                    deploymentNode "snet-aks" "" "" "Microsoft Azure - Subnet" {
                                        deploymentNode "aks-store" "" "" "Microsoft Azure - Kubernetes Services" {
                                            nWeb = containerInstance web
                                            nApi = containerInstance api
                                        }
                                    }
                                    deploymentNode "snet-workers" "" "" "Microsoft Azure - Subnet" {
                                        deploymentNode "Zone 1" "" "" "Microsoft Azure - Availability Zone" {
                                            deploymentNode "vmss-workers" "" "" "Microsoft Azure - VM Scale Sets" {
                                                deploymentNode "Virtual machine" "" "" "Microsoft Azure - Virtual Machine" {
                                                    containerInstance worker
                                                }
                                            }
                                        }
                                        deploymentNode "Zone 2" "" "" "Microsoft Azure - Availability Zone" {
                                            deploymentNode "SQL Database" "" "" "Microsoft Azure - SQL Database" {
                                                containerInstance db
                                            }
                                        }
                                    }
                                    deploymentNode "snet-cache" "" "" "Microsoft Azure - Subnet" {
                                        deploymentNode "avail-cache" "" "" "Microsoft Azure - Availability Sets" {
                                            deploymentNode "Azure Cache for Redis" "" "" "Microsoft Azure - Cache Redis" {
                                                containerInstance cache
                                            }
                                        }
                                    }
                                }
                                deploymentNode "Service Bus" "" "" "Microsoft Azure - Azure Service Bus" {
                                    containerInstance topic
                                }
                            }
                        }
                    }
                }
            }
            deploymentNode "Head office" "" "" "Microsoft Azure - On-Premises" {
                containerInstance erp
            }
        }
    }

    views {
        deployment x live "AzureDeployment" "A simple Microsoft Azure deployment." {
            include *
            autoLayout lr
            properties {
                renderizr.style azure
            }
        }
        deployment x nested "AzureNested" "Every Microsoft Azure group kind, nested." {
            include *
            autoLayout lr
            properties {
                renderizr.style azure
            }
        }
        styles {
            element "Application" {
                shape RoundedBox
            }
            element "Database" {
                shape Cylinder
            }
        }
        theme https://raw.githubusercontent.com/structurizr/themes/refs/heads/master/microsoft-azure-2024.07.15/icons.json
    }
}
