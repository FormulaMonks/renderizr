# Hand translation of the AmazonWebServicesDeployment view
from diagrams import Cluster, Diagram, Edge
from diagrams.aws.network import Route53, ELB
from diagrams.aws.compute import EC2
from diagrams.aws.database import RDSMysqlInstance
import sys
out = sys.argv[1]
with Diagram("Amazon Web Services Example - Live", filename=out, show=False, direction="LR", outformat="png"):
    with Cluster("Amazon Web Services"):
        with Cluster("US-East-1"):
            dns = Route53("DNS router")
            lb = ELB("Load Balancer")
            with Cluster("Autoscaling group"):
                web = EC2("Web Application\n(Amazon EC2 - Ubuntu server)")
            with Cluster("Amazon RDS"):
                db = RDSMysqlInstance("Database Schema\n(MySQL)")
    dns >> Edge(label="Forwards requests to [HTTPS]") >> lb
    lb >> Edge(label="Forwards requests to [HTTPS]") >> web
    web >> Edge(label="Reads from and writes to [MySQL/SSL]") >> db
