workspace "Oracle Cloud Infrastructure provider style" "Prototype (#401): deployment views in Oracle Cloud Infrastructure's style." {

    model {
        user = person "Customer"
        x = softwareSystem "Online Store" {
            web = container "Storefront" "Serves the shop." "Node.js" "Application"
            api = container "Orders API" "Takes orders." "Java" "Application"
            worker = container "Fulfilment Worker" "Ships orders." "Python" "Application"
            db = container "Orders Database" "Stores orders." "Autonomous Database" "Database"
            files = container "Product Images" "Holds images." "" "Database"
            topic = container "Order Events" "Carries order events." "" "Queue"
            erp = container "ERP" "Books invoices." "E-Business Suite" "Application"
        }
        user -> web "Browses" "HTTPS"
        web -> api "Places orders with" "HTTPS"
        web -> files "Loads images from" "HTTPS"
        api -> db "Reads from and writes to" "SQL"
        api -> topic "Publishes to"
        worker -> topic "Subscribes to"
        worker -> erp "Books invoices in" "HTTPS"

        live = deploymentEnvironment "Live" {
            deploymentNode "Oracle Cloud" "" "" "Oracle Cloud Infrastructure - Oracle Cloud" {
                dns = infrastructureNode "DNS" "" "" "Oracle Cloud Infrastructure - Domain Name System"
                deploymentNode "US East (Ashburn)" "" "" "Oracle Cloud Infrastructure - Region" {
                    deploymentNode "vcn-store" "" "" "Oracle Cloud Infrastructure - Virtual Cloud Network" {
                        igw = infrastructureNode "Internet gateway" "" "" "Oracle Cloud Infrastructure - Internet Gateway"
                        deploymentNode "Public subnet" "" "" "Oracle Cloud Infrastructure - Public Subnet" {
                            lb = infrastructureNode "Load balancer" "" "" "Oracle Cloud Infrastructure - Load Balancer"
                        }
                        deploymentNode "App subnet" "" "" "Oracle Cloud Infrastructure - Private Subnet" {
                            deploymentNode "Web VM" "" "" "Oracle Cloud Infrastructure - Virtual Machine" {
                                liveWeb = containerInstance web
                            }
                            deploymentNode "API VM" "" "" "Oracle Cloud Infrastructure - Virtual Machine" {
                                liveApi = containerInstance api
                            }
                        }
                        deploymentNode "DB subnet" "" "" "Oracle Cloud Infrastructure - Private Subnet" {
                            deploymentNode "Autonomous Database" "" "" "Oracle Cloud Infrastructure - Autonomous Database" {
                                liveDb = containerInstance db
                            }
                        }
                    }
                    deploymentNode "Object Storage" "" "" "Oracle Cloud Infrastructure - Object Storage" {
                        containerInstance files
                    }
                }
            }
            dns -> igw "Resolves to"
            igw -> lb "Routes to"
            lb -> liveWeb "Forwards to" "HTTPS"
        }

        nested = deploymentEnvironment "Nested" {
            deploymentNode "Oracle Cloud" "" "" "Oracle Cloud Infrastructure - Oracle Cloud" {
                deploymentNode "contoso" "" "" "Oracle Cloud Infrastructure - Tenancy" {
                    deploymentNode "US East (Ashburn)" "" "" "Oracle Cloud Infrastructure - Region" {
                        deploymentNode "store-prod" "" "" "Oracle Cloud Infrastructure - Compartments" {
                            deploymentNode "vcn-store" "" "" "Oracle Cloud Infrastructure - Virtual Cloud Network" {
                                deploymentNode "App subnet" "" "" "Oracle Cloud Infrastructure - Private Subnet" {
                                    deploymentNode "AD 1" "" "" "Oracle Cloud Infrastructure - Availability Domain" {
                                        deploymentNode "Fault domain 1" "" "" "Oracle Cloud Infrastructure - Fault Domain" {
                                            deploymentNode "oke-store" "" "" "Oracle Cloud Infrastructure - Container Engine For Kubernetes" {
                                                nWeb = containerInstance web
                                                nApi = containerInstance api
                                            }
                                        }
                                        deploymentNode "Fault domain 2" "" "" "Oracle Cloud Infrastructure - Fault Domain" {
                                            deploymentNode "workers" "" "" "Oracle Cloud Infrastructure - Instance Pools" {
                                                deploymentNode "Virtual machine" "" "" "Oracle Cloud Infrastructure - Virtual Machine" {
                                                    containerInstance worker
                                                }
                                            }
                                        }
                                    }
                                }
                                deploymentNode "DB subnet" "" "" "Oracle Cloud Infrastructure - Private Subnet" {
                                    deploymentNode "Autonomous Database" "" "" "Oracle Cloud Infrastructure - Autonomous Database" {
                                        containerInstance db
                                    }
                                }
                                drg = infrastructureNode "DRG" "" "" "Oracle Cloud Infrastructure - Dynamic Routing Gateway"
                            }
                            deploymentNode "Streaming" "" "" "Oracle Cloud Infrastructure - Streaming" {
                                containerInstance topic
                            }
                        }
                    }
                }
            }
            deploymentNode "Head office" "" "" "Oracle Cloud Infrastructure - OnPremises Data Center" {
                cpe = infrastructureNode "CPE" "" "" "Oracle Cloud Infrastructure - Customer Premises Equipment"
                containerInstance erp
            }
            drg -> cpe "Connects over IPSec VPN"
        }
    }

    views {
        deployment x live "OracleDeployment" "A simple Oracle Cloud Infrastructure deployment." {
            include *
            autoLayout lr
            properties {
                renderizr.style oracle-cloud
            }
        }
        deployment x nested "OracleNested" "Every Oracle Cloud Infrastructure group kind, nested." {
            include *
            autoLayout lr
            properties {
                renderizr.style oracle-cloud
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
        theme https://raw.githubusercontent.com/structurizr/themes/refs/heads/master/oracle-cloud-infrastructure-2023.04.01/theme.json
    }
}
