workspace "Kubernetes provider style" "Prototype (#402): deployment views in the Kubernetes community's style." {

    model {
        x = softwareSystem "Online Store" {
            web = container "Storefront" "Serves the shop." "Node.js" "Application"
            api = container "Orders API" "Takes orders." "Java" "Application"
            worker = container "Fulfilment Worker" "Ships orders." "Python" "Application"
            db = container "Orders Database" "Stores orders." "PostgreSQL" "Database"
            agent = container "Log Agent" "Ships logs." "Fluent Bit" "Application"
        }
        web -> api "Places orders with" "HTTPS"
        api -> db "Reads from and writes to" "SQL"
        worker -> db "Reads from" "SQL"

        live = deploymentEnvironment "Live" {
            deploymentNode "Cluster" "" "" "Kubernetes - cluster" {
                deploymentNode "store" "" "" "Kubernetes - ns" {
                    ing = infrastructureNode "store.example.com" "" "" "Kubernetes - ing"
                    svc = infrastructureNode "storefront-svc" "" "" "Kubernetes - svc"
                    hpa = infrastructureNode "storefront-hpa" "" "" "Kubernetes - hpa"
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
                    pvc = infrastructureNode "data-orders-db-0" "" "" "Kubernetes - pvc"
                }
            }
            ing -> svc "Routes to"
            svc -> liveWeb "Forwards to" "HTTP"
            hpa -> liveWeb "Scales"
        }

        nested = deploymentEnvironment "Nested" {
            deploymentNode "AWS" "" "" "Amazon Web Services - Cloud" {
                deploymentNode "US East (N. Virginia)" "" "" "Amazon Web Services - Region" {
                    deploymentNode "vpc-store" "" "" "Amazon Web Services - VPC Virtual private cloud VPC" {
                        nlb = infrastructureNode "Load balancer" "" "" "Amazon Web Services - Elastic Load Balancing Network Load Balancer"
                        deploymentNode "Private subnet" "" "" "Amazon Web Services - VPC subnet private" {
                            deploymentNode "eks-store" "" "" "Kubernetes - cluster" {
                                deploymentNode "ip-10-0-1-12" "" "" "Kubernetes - node" {
                                    deploymentNode "fluent-bit" "" "" "Kubernetes - ds" {
                                        containerInstance agent
                                    }
                                }
                                deploymentNode "store" "" "" "Kubernetes - ns" {
                                    nIng = infrastructureNode "store.example.com" "" "" "Kubernetes - ing"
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
            nlb -> nIng "Forwards to"
            nIng -> nWebA "Routes to" "HTTP"
            nIng -> nWebB "Routes to" "HTTP"
        }
    }

    views {
        deployment x live "KubernetesDeployment" "A simple Kubernetes deployment." {
            include *
            autoLayout lr
            properties {
                renderizr.style kubernetes
            }
        }
        deployment x nested "KubernetesNested" "Every Kubernetes group kind, in an AWS region." {
            include *
            autoLayout lr
            properties {
                renderizr.style "aws, kubernetes"
            }
        }
        styles {
            element "Application" {
                shape RoundedBox
            }
            element "Database" {
                shape Cylinder
            }
            element "Kubernetes - cluster" {
                icon https://raw.githubusercontent.com/kubernetes/kubernetes/master/logo/logo.svg
            }
        }
        theme https://raw.githubusercontent.com/structurizr/themes/refs/heads/master/kubernetes-v0.3/theme.json
        theme https://raw.githubusercontent.com/structurizr/themes/refs/heads/master/amazon-web-services-2023.01.31/theme.json
    }
}
