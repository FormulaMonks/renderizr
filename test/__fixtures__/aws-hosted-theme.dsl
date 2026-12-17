workspace "AWS hosted theme" "A platform that calls Amazon Bedrock, drawn in the aws provider style on Renderizr's hosted AWS theme (#444)." {

    model {
        user = person "Analyst"
        x = softwareSystem "Assistant Platform" {
            web = container "Chat UI" "Answers questions." "React" "Application"
            api = container "Agent API" "Plans and calls tools." "Python" "Application"
            db = container "Conversation Store" "Keeps conversations." "PostgreSQL" "Database"
        }
        user -> web "Asks questions in" "HTTPS"
        web -> api "Sends prompts to" "HTTPS"
        api -> db "Reads from and writes to" "SQL"

        live = deploymentEnvironment "Live" {
            deploymentNode "AWS" "" "" "Amazon Web Services - Cloud" {
                deploymentNode "US East (N. Virginia)" "" "" "Amazon Web Services - Region" {
                    cdn = infrastructureNode "CloudFront" "" "" "Amazon Web Services - CloudFront"
                    bedrock = infrastructureNode "Amazon Bedrock" "Foundation models." "" "Amazon Web Services - Bedrock"
                    agentCore = infrastructureNode "Bedrock AgentCore" "Agent runtime and memory." "" "Amazon Web Services - Bedrock AgentCore"
                    deploymentNode "vpc-assistant" "" "" "Amazon Web Services - VPC Virtual private cloud VPC" {
                        deploymentNode "Private subnet" "" "" "Amazon Web Services - VPC subnet private" {
                            deploymentNode "AWS Lambda" "" "" "Amazon Web Services - Lambda" {
                                liveApi = containerInstance api
                            }
                            deploymentNode "Amazon Aurora" "" "" "Amazon Web Services - Aurora" {
                                containerInstance db
                            }
                        }
                    }
                    deploymentNode "Amazon S3" "" "" "Amazon Web Services - Simple Storage Service" {
                        liveWeb = containerInstance web
                    }
                }
            }
            cdn -> liveWeb "Serves" "HTTPS"
            liveApi -> bedrock "Invokes models on" "HTTPS"
            liveApi -> agentCore "Runs agents on" "HTTPS"
        }
    }

    views {
        deployment x live "AssistantOnAws" "Bedrock and Bedrock AgentCore, which no Structurizr AWS theme tags, draw their own icons." {
            include *
            autoLayout lr
            properties {
                renderizr.style aws
            }
        }
        deployment x live "AssistantPlain" "The same environment with no provider style: the theme's icons on ordinary boxes." {
            include *
            autoLayout lr
        }
        styles {
            element "Application" {
                shape RoundedBox
            }
            element "Database" {
                shape Cylinder
            }
        }
        theme https://cdn.jsdelivr.net/gh/FormulaMonks/renderizr@v3.6.0/themes/aws-2026-07-31.json
    }
}
