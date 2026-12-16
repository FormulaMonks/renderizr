workspace "OpenShift provider style" "Prototype (#403): deployment views in Red Hat OpenShift's style." {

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
            deploymentNode "Data center" "" "" "OpenShift - Data Center" {
                deploymentNode "ocp-prod" "" "" "OpenShift - Cluster" {
                    deploymentNode "store" "" "" "OpenShift - Project" {
                        route = infrastructureNode "store.apps.example.com" "" "" "OpenShift - Route"
                        svc = infrastructureNode "storefront-svc" "" "" "Kubernetes - svc"
                        deploymentNode "storefront" "" "" "Kubernetes - deploy" {
                            deploymentNode "storefront" "" "" "Kubernetes - pod" "3" {
                                liveWeb = containerInstance web
                            }
                        }
                        deploymentNode "orders-api" "" "" "Kubernetes - deploy" {
                            deploymentNode "orders-api" "" "" "Kubernetes - pod" "2" {
                                containerInstance api
                            }
                        }
                        deploymentNode "orders-db" "" "" "Kubernetes - sts" {
                            deploymentNode "orders-db-0" "" "" "Kubernetes - pod" {
                                containerInstance db
                            }
                        }
                        build = infrastructureNode "storefront-build" "" "" "OpenShift - Build Config"
                        image = infrastructureNode "storefront-image" "" "" "OpenShift - Image Stream"
                    }
                }
            }
            route -> svc "Routes to"
            svc -> liveWeb "Forwards to" "HTTP"
            build -> image "Pushes to"
        }

        nested = deploymentEnvironment "Nested" {
            deploymentNode "AWS" "" "" "Amazon Web Services - Cloud" {
                deploymentNode "US East (N. Virginia)" "" "" "Amazon Web Services - Region" {
                    deploymentNode "vpc-store" "" "" "Amazon Web Services - VPC Virtual private cloud VPC" {
                        deploymentNode "Private subnet" "" "" "Amazon Web Services - VPC subnet private" {
                            deploymentNode "rosa-prod" "" "" "OpenShift - Cluster" {
                                deploymentNode "Control plane" "" "" "OpenShift - Control Plane" {
                                    apiServer = infrastructureNode "API server" "" "" "Kubernetes - api"
                                }
                                deploymentNode "us-east-1a" "" "" "OpenShift - Zone" {
                                    deploymentNode "worker-1" "" "" "Kubernetes - node" {
                                        deploymentNode "vector" "" "" "Kubernetes - ds" {
                                            containerInstance agent
                                        }
                                    }
                                }
                                deploymentNode "store" "" "" "OpenShift - Project" {
                                    nRoute = infrastructureNode "store.apps.example.com" "" "" "OpenShift - Route"
                                    deploymentNode "storefront" "" "" "Kubernetes - deploy" {
                                        deploymentNode "storefront-a" "" "" "Kubernetes - pod" {
                                            nWebA = containerInstance web
                                        }
                                        deploymentNode "storefront-b" "" "" "Kubernetes - pod" {
                                            nWebB = containerInstance web
                                        }
                                    }
                                    deploymentNode "orders-api" "" "" "Kubernetes - deploy" {
                                        deploymentNode "orders-api" "" "" "Kubernetes - pod" {
                                            containerInstance api
                                        }
                                    }
                                    operator = infrastructureNode "postgres-operator" "" "" "OpenShift - Operator"
                                }
                                deploymentNode "jobs" "" "" "Kubernetes - ns" {
                                    deploymentNode "fulfilment" "" "" "Kubernetes - cronjob" {
                                        containerInstance worker
                                    }
                                }
                            }
                        }
                        deploymentNode "Data subnet" "" "" "Amazon Web Services - VPC subnet private" {
                            deploymentNode "Amazon RDS" "" "" "Amazon Web Services - RDS" {
                                containerInstance db
                            }
                        }
                    }
                }
            }
            deploymentNode "Head office" "" "" "OpenShift - Data Center" {
                deploymentNode "Rack 1" "" "" "OpenShift - Physical" {
                    deploymentNode "esx-01" "" "" "OpenShift - Virtualized" {
                        deploymentNode "ocp-edge" "" "" "OpenShift - Cluster" {
                            deploymentNode "edge" "" "" "Kubernetes - ns" {
                                deploymentNode "edge-agent" "" "" "Kubernetes - deploy" {
                                    containerInstance agent
                                }
                            }
                        }
                    }
                }
            }
            nRoute -> nWebA "Routes to" "HTTP"
            nRoute -> nWebB "Routes to" "HTTP"
        }
    }

    views {
        deployment x live "OpenShiftDeployment" "A simple OpenShift deployment." {
            include *
            autoLayout lr
            properties {
                renderizr.style openshift
            }
        }
        deployment x nested "OpenShiftNested" "Every OpenShift group kind, with a ROSA cluster in an AWS region and an edge cluster on premises." {
            include *
            autoLayout lr
            properties {
                renderizr.style "aws, openshift"
            }
        }
        styles {
            element "Application" {
                shape RoundedBox
            }
            element "Database" {
                shape Cylinder
            }
            # No Structurizr theme covers OpenShift, so its kinds take icons
            # from Red Hat's own set (@rhds/icons, CC-BY-4.0). Red Hat's
            # product logos need a separate agreement, so none is used.
            element "OpenShift - Cluster" {
                icon https://cdn.jsdelivr.net/npm/@rhds/icons@2.3.1/standard/cluster.svg
            }
            element "OpenShift - Route" {
                icon https://cdn.jsdelivr.net/npm/@rhds/icons@2.3.1/ui/route.svg
            }
            element "OpenShift - Build Config" {
                icon https://cdn.jsdelivr.net/npm/@rhds/icons@2.3.1/ui/build.svg
            }
            element "OpenShift - Image Stream" {
                icon https://cdn.jsdelivr.net/npm/@rhds/icons@2.3.1/standard/container-image.svg
            }
            element "OpenShift - Operator" {
                icon https://cdn.jsdelivr.net/npm/@rhds/icons@2.3.1/standard/operator.svg
            }
        }
        theme https://raw.githubusercontent.com/structurizr/themes/refs/heads/master/kubernetes-v0.3/theme.json
        theme https://raw.githubusercontent.com/structurizr/themes/refs/heads/master/amazon-web-services-2023.01.31/theme.json
    }
}
