workspace "Google Cloud provider style" "Prototype (#399): deployment views in Google Cloud's style." {

    model {
        user = person "Customer"
        x = softwareSystem "Online Store" {
            web = container "Storefront" "Serves the shop." "Node.js" "Application"
            api = container "Orders API" "Takes orders." "Go" "Application"
            worker = container "Fulfilment Worker" "Ships orders." "Python" "Application"
            db = container "Orders Database" "Stores orders." "PostgreSQL" "Database"
            cache = container "Session Cache" "Keeps sessions." "Redis" "Database"
            files = container "Product Images" "Holds images." "" "Database"
            topic = container "Order Events" "Carries order events." "" "Queue"
            erp = container "ERP" "Books invoices." "SAP" "Application"
        }
        user -> web "Browses" "HTTPS"
        web -> api "Places orders with" "gRPC"
        web -> files "Loads images from" "HTTPS"
        web -> cache "Reads sessions from" "RESP"
        api -> db "Reads from and writes to" "SQL"
        api -> topic "Publishes to"
        worker -> topic "Subscribes to"
        worker -> erp "Books invoices in" "HTTPS"

        live = deploymentEnvironment "Live" {
            deploymentNode "Google Cloud" "" "" "Google Cloud - Google Cloud" {
                deploymentNode "online-store-prod" "" "" "Google Cloud - Project" {
                    dns = infrastructureNode "Cloud DNS" "" "" "Google Cloud - Cloud DNS"
                    lb = infrastructureNode "Load balancer" "" "" "Google Cloud - Cloud Load Balancing"
                    deploymentNode "us-central1" "" "" "Google Cloud - Region" {
                        deploymentNode "Cloud Run" "" "" "Google Cloud - Cloud Run" {
                            liveWeb = containerInstance web
                        }
                        deploymentNode "Cloud SQL" "" "" "Google Cloud - Cloud SQL" {
                            deploymentNode "PostgreSQL 16" {
                                liveDb = containerInstance db
                            }
                        }
                        deploymentNode "Cloud Run " "" "" "Google Cloud - Cloud Run" {
                            liveApi = containerInstance api
                        }
                    }
                    deploymentNode "Cloud Storage" "" "" "Google Cloud - Cloud Storage" {
                        containerInstance files
                    }
                }
            }
            dns -> lb "Resolves to"
            lb -> liveWeb "Forwards to" "HTTPS"
        }

        nested = deploymentEnvironment "Nested" {
            deploymentNode "Google Cloud" "" "" "Google Cloud - Google Cloud" {
                deploymentNode "Billing account" "" "" "Google Cloud - Account" {
                    deploymentNode "online-store-prod" "" "" "Google Cloud - Project" {
                        deploymentNode "shop-vpc" "" "" "Google Cloud - VPC Network" {
                            deploymentNode "allow-https" "" "" "Google Cloud - Firewall" {
                                deploymentNode "us-central1" "" "" "Google Cloud - Region" {
                                    deploymentNode "shop-subnet" "" "" "Google Cloud - Subnetwork" {
                                        deploymentNode "us-central1-a" "" "" "Google Cloud - Zone" {
                                            deploymentNode "shop-cluster" "" "" "Google Cloud - Kubernetes Cluster" {
                                                deploymentNode "storefront-7d9f" "" "" "Google Cloud - Pod" {
                                                    nWeb = containerInstance web
                                                }
                                                deploymentNode "orders-5c2a" "" "" "Google Cloud - Pod" {
                                                    nApi = containerInstance api
                                                }
                                            }
                                            deploymentNode "workers" "" "" "Google Cloud - Instance Group" {
                                                deploymentNode "Compute Engine" "" "" "Google Cloud - Compute Engine" {
                                                    containerInstance worker
                                                }
                                            }
                                        }
                                        deploymentNode "us-central1-b" "" "" "Google Cloud - Zone" {
                                            deploymentNode "db-replicas" "" "" "Google Cloud - Replica Pool" {
                                                deploymentNode "Cloud SQL" "" "" "Google Cloud - Cloud SQL" {
                                                    containerInstance db
                                                }
                                            }
                                            deploymentNode "Memorystore" "" "" "Google Cloud - Cloud Memorystore" {
                                                containerInstance cache
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        deploymentNode "Messaging" "" "" "Google Cloud - Logical Grouping" {
                            deploymentNode "Pub/Sub" "" "" "Google Cloud - Cloud PubSub" {
                                containerInstance topic
                            }
                        }
                        deploymentNode "Analytics (optional)" "" "" "Google Cloud - Optional Component" {
                            infrastructureNode "BigQuery" "" "" "Google Cloud - BigQuery"
                        }
                    }
                }
            }
            deploymentNode "Head office" "" "" "Google Cloud - On-Premises" {
                deploymentNode "Finance systems" "" "" "Google Cloud - Infrastructure System" {
                    containerInstance erp
                }
            }
            deploymentNode "Partners" "" "" "Google Cloud - External SaaS Providers" {
                infrastructureNode "Payment provider"
            }
            deploymentNode "Data feeds" "" "" "Google Cloud - External Data Sources" {
                infrastructureNode "Supplier catalog"
            }
            deploymentNode "Edge network" "" "" "Google Cloud - External Infrastructure 1st Party" {
                infrastructureNode "Cloud CDN" "" "" "Google Cloud - Cloud CDN"
            }
            deploymentNode "Shipping carrier" "" "" "Google Cloud - External Infrastructure 3rd Party" {
                infrastructureNode "Carrier API"
            }
        }
    }

    views {
        deployment x live "GoogleCloudDeployment" "A simple Google Cloud deployment." {
            include *
            autoLayout lr
            properties {
                renderizr.style google-cloud
            }
        }
        deployment x nested "GoogleCloudNested" "Every Google Cloud group kind, nested." {
            include *
            autoLayout lr
            properties {
                renderizr.style google-cloud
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
        theme https://raw.githubusercontent.com/structurizr/themes/refs/heads/master/google-cloud-v1.5/theme.json
    }
}
