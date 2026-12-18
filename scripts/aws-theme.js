/**
 * Builds `themes/aws-<release>.json` from an unzipped AWS Architecture Icons
 * package: `pnpm themes:aws <package-dir> <release>` (ADR 33, ADR 35).
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";

/** The commit of github.com/structurizr/themes whose AWS tags the theme keeps. */
const STRUCTURIZR_THEMES =
    "https://raw.githubusercontent.com/structurizr/themes/67da2b503abc708f941e5aa2ea35dd553f742c3a";

/** Newest first: a tag the newer themes give an icon keeps that icon. */
const STRUCTURIZR_VERSIONS = ["2023.01.31", "2022.04.30", "2020.04.30"];

const PREFIX = "Amazon Web Services - ";

const EFS = "Res_Amazon-Elastic-File-System";
const IAM = "Res_AWS-Identity-Access-Management";
const S3 = "Res_Amazon-Simple-Storage-Service";
const SAGEMAKER = "Res_Amazon-SageMaker-AI";

/** Structurizr tags whose icon AWS renamed, by suffix, to the current icon. */
const RENAMES = {
    "Application Composer": "Arch_AWS-Infrastructure-Composer",
    "Category Database": "Arch-Category_Databases",
    "Category Game Tech": "Arch-Category_Games",
    "Category Machine Learning": "Arch-Category_Artificial-Intelligence",
    "Category Management Governance": "Arch-Category_Management-Tools",
    "Category Migration Transfer": "Arch-Category_Migration-Modernization",
    "Category Security Identity Compliance": "Arch-Category_Security-Identity",
    "Certificate Authority": "Arch_AWS-Private-Certificate-Authority",
    "Database Migration Service Database Migration Workflow":
        "Res_AWS-Database-Migration-Service_Database-migration-workflow-or-job",
    "AWS Database Migration Service Database migration workflow job":
        "Res_AWS-Database-Migration-Service_Database-migration-workflow-or-job",
    "AWS Direct Connect Gateway": "Res_AWS-Direct-Connect_Gateway",
    "AWS Identity Access Management AWS IAM Access Analyzer": `${IAM}_IAM-Access-Analyzer`,
    "Data lake Resource": "Res_AWS-Lake-Formation_Data-Lake",
    "DocumentDB with MongoDB compatibility": "Arch_Amazon-DocumentDB",
    "EC2 Container Registry": "Arch_Amazon-Elastic-Container-Registry",
    "EC2 Container Registry Image":
        "Res_Amazon-Elastic-Container-Registry_Image",
    "EC2 Container Registry Registry":
        "Res_Amazon-Elastic-Container-Registry_Registry",
    "EKS Cloud": "Arch_Amazon-Elastic-Kubernetes-Service",
    "Elastic Container Kubernetes": "Arch_Amazon-Elastic-Kubernetes-Service",
    "Elastic Block Store EBS Snapshot":
        "Res_Amazon-Elastic-Block-Store_Snapshot",
    "Elastic Block Store EBS Volume": "Res_Amazon-Elastic-Block-Store_Volume",
    "Elastic File System EFS": "Arch_Amazon-EFS",
    "Elastic File System EFS File system": `${EFS}_File-System`,
    "Elastic File System Intelligent Tiering": `${EFS}_EFS-Intelligent-Tiering`,
    "Elastic File System One Zone": `${EFS}_EFS-One-Zone`,
    "Elastic File System One Zone Infrequent Access": `${EFS}_EFS-One-Zone-Infrequent-Access`,
    "Elastic File System Standard": `${EFS}_EFS-Standard`,
    "Elastic File System Standard Infrequent Access": `${EFS}_EFS-Standard-Infrequent-Access`,
    "Elastic Load Balancing ELB Application load balancer":
        "Res_Elastic-Load-Balancing_Application-Load-Balancer",
    "Elastic Load Balancing ELB Network load balancer":
        "Res_Elastic-Load-Balancing_Network-Load-Balancer",
    "ElastiCache For Memcached":
        "Res_Amazon-ElastiCache_ElastiCache-for-Memcached",
    "ElastiCache For Redis": "Res_Amazon-ElastiCache_ElastiCache-for-Redis",
    "Elasticsearch Service": "Arch_Amazon-OpenSearch-Service",
    "Fault Injection Simulator": "Arch_AWS-Fault-Injection-Service",
    GameLift: "Arch_Amazon-GameLift-Servers",
    "Generic database": "Res_Database",
    "Identity and Access Management IAM AWS STS": `${IAM}_AWS-STS`,
    "Identity and Access Management IAM AWS STS Alternate": `${IAM}_AWS-STS-Alternate`,
    "Identity and Access Management IAM Add on": `${IAM}_Add-on`,
    "Identity and Access Management IAM Data Encryption Key": `${IAM}_Data-Encryption-Key`,
    "Identity and Access Management IAM Encrypted Data": `${IAM}_Encrypted-Data`,
    "Identity and Access Management IAM Long term Security Credential": `${IAM}_Long-Term-Security-Credential`,
    "Identity and Access Management IAM MFA Token": `${IAM}_MFA-Token`,
    "Identity and Access Management IAM Permissions": `${IAM}_Permissions`,
    "Identity and Access Management IAM Role": `${IAM}_Role`,
    "Identity and Access Management IAM Temporary Security Credential": `${IAM}_Temporary-Security-Credential`,
    "Kinesis Data Analytics": "Arch_Amazon-Managed-Service-for-Apache-Flink",
    "Kinesis Data Firehose": "Arch_Amazon-Data-Firehose",
    "Kinesis Firehose": "Arch_Amazon-Data-Firehose",
    "Managed Service for Grafana": "Arch_Amazon-Managed-Grafana",
    "Managed Streaming for Kafka":
        "Arch_Amazon-Managed-Streaming-for-Apache-Kafka",
    "MemoryDB for Redis": "Arch_Amazon-MemoryDB",
    Outposts: "Arch_AWS-Outposts-family",
    "Personal Health Dashboard": "Arch_AWS-Health-Dashboard",
    QuickSight: "Arch_Amazon-Quick",
    Quicksight: "Arch_Amazon-Quick",
    "RDS Amazon Aurora instance": "Res_Amazon-Aurora-Instance",
    "RDS Amazon RDS instance": "Res_Amazon-Aurora_Amazon-RDS-Instance",
    "RDS MariaDB instance": "Res_Amazon-Aurora-MariaDB-Instance",
    "RDS MySQL instance": "Res_Amazon-Aurora-MySQL-Instance",
    "RDS Oracle instance": "Res_Amazon-Aurora-Oracle-Instance",
    "RDS PostgreSQL instance": "Res_Amazon-Aurora-PostgreSQL-Instance",
    "RDS SQL Server instance": "Res_Amazon-Aurora-SQL-Server-Instance",
    "Route 53 Application Recovery Controller":
        "Arch_Amazon-Application-Recovery-Controller",
    "S3 Glacier": "Arch_Amazon-Simple-Storage-Service-Glacier",
    "S3 Glacier Archive": "Res_Amazon-Simple-Storage-Service-Glacier_Archive",
    "S3 Glacier Vault": "Res_Amazon-Simple-Storage-Service-Glacier_Vault",
    "SageMaker Canvas": `${SAGEMAKER}_Canvas`,
    "SageMaker Geospatial ML": `${SAGEMAKER}_Geospatial-ML`,
    "SageMaker Model": `${SAGEMAKER}_Model`,
    "SageMaker Notebook": `${SAGEMAKER}_Notebook`,
    "SageMaker Shadow Testing": `${SAGEMAKER}_Shadow-Testing`,
    "SageMaker Train": `${SAGEMAKER}_Train`,
    "Shield Shield Advanced": "Res_AWS-Shield_AWS-Shield-Advanced",
    "Simple Notification Service SNS Email Notification":
        "Res_Amazon-Simple-Notification-Service_Email-Notification",
    "Simple Notification Service SNS HTTP Notification":
        "Res_Amazon-Simple-Notification-Service_HTTP-Notification",
    "Simple Notification Service SNS Topic":
        "Res_Amazon-Simple-Notification-Service_Topic",
    "Simple Queue Service SQS Message":
        "Res_Amazon-Simple-Queue-Service_Message",
    "Simple Queue Service SQS Queue": "Res_Amazon-Simple-Queue-Service_Queue",
    "Simple Storage Service S3 Bucket": `${S3}_Bucket`,
    "Simple Storage Service S3 Bucket with Objects": `${S3}_Bucket-With-Objects`,
    "Simple Storage Service S3 Object": `${S3}_Object`,
    "Single Sign On": "Arch_AWS-IAM-Identity-Center",
    "Snow Family Snowball Import Export":
        "Res_AWS-Snowball_Snowball-Import-Export",
    "Step Function": "Arch_AWS-Step-Functions",
    "Traditional server": "Res_Server",
    VPC: "Arch_Amazon-Virtual-Private-Cloud",
    "VPC Peering": "Res_Amazon-VPC_Peering-Connection",
    "VPC subnet private": "Group_Private-subnet",
    "VPC subnet public": "Group_Public-subnet",
    "WorkSpaces Family": "Arch_Amazon-WorkSpaces",
    "WorkSpaces Family Amazon WorkSpaces": "Arch_Amazon-WorkSpaces",
};

const withoutKind = (key) => key.replace(/^[^_]+_/, "");

/** The name and kind of an icon file, or `undefined` for one the theme skips. */
export function iconFile(path) {
    const file = basename(path);
    // AWS's logo is a trademark, which the icons' grant does not cover.
    if (/logo/i.test(file)) return undefined;
    const arch = /^Arch_(.+)_64\.svg$/.exec(file);
    if (arch && path.includes("/64/")) {
        return { key: `Arch_${arch[1]}`, dark: false };
    }
    const category = /^Arch-Category_(.+)_64\.svg$/.exec(file);
    if (category) return { key: `Arch-Category_${category[1]}`, dark: false };
    const resource = /^Res_(.+)_48(_Light|_Dark)?\.svg$/.exec(file);
    if (resource) {
        return { key: `Res_${resource[1]}`, dark: resource[2] === "_Dark" };
    }
    const group = /^(.+)_32(_Dark)?\.svg$/.exec(file);
    if (group && path.includes("Architecture-Group-Icons")) {
        return { key: `Group_${group[1]}`, dark: Boolean(group[2]) };
    }
    return undefined;
}

/** The key a Structurizr theme's icon file name stands for. */
export function legacyKey(icon) {
    return icon
        .replace(/\.png$/, "")
        .replace(/_Light$/, "")
        .replace(/_48$/, "")
        .trim();
}

/** Letters and digits only, so the 2020 file names match the current ones. */
export const loose = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The tag Structurizr's 2023.01.31 theme gives an icon file of its kind. */
export function tagOf(key) {
    const words = (text) => text.replace(/[-_]+/g, " ").trim();
    const [, kind, name] = /^([^_]+)_(.+)$/.exec(key);
    if (kind === "Arch-Category") return `${PREFIX}Category ${words(name)}`;
    if (kind === "Group") return `${PREFIX}${words(name)}`;
    const strip = kind === "Arch" ? /^(Amazon|AWS)-/ : /^Amazon-/;
    return `${PREFIX}${words(name.replace(strip, ""))}`;
}

/** Each SVG file under `dir`, recursively, skipping macOS metadata. */
function svgFiles(dir) {
    return readdirSync(dir, { withFileTypes: true, recursive: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".svg"))
        .map((entry) => join(entry.parentPath, entry.name))
        .filter((path) => !path.includes("__MACOSX"))
        .sort();
}

/** The file's own bytes as a data URI, escaped and otherwise unmodified. */
export const dataUri = (svg) =>
    `data:image/svg+xml,${svg.replace(/[%#<>"\r\n\t]/g, (char) => encodeURIComponent(char))}`;

/** `{ key -> { light, dark } }` for every icon the package holds. */
function indexIcons(dir) {
    const icons = new Map();
    for (const path of svgFiles(dir)) {
        const file = iconFile(relative(dir, path).split("\\").join("/"));
        if (!file) continue;
        const entry = icons.get(file.key) ?? {};
        entry[file.dark ? "dark" : "light"] = readFileSync(path, "utf8");
        icons.set(file.key, entry);
    }
    return icons;
}

async function structurizrTags() {
    const themes = await Promise.all(
        STRUCTURIZR_VERSIONS.map(async (version) => {
            const url = `${STRUCTURIZR_THEMES}/amazon-web-services-${version}/theme.json`;
            const response = await fetch(url);
            if (!response.ok) throw new Error(`${url}: ${response.status}`);
            return (await response.json()).elements;
        }),
    );
    return themes.flat().filter((style) => style.tag.startsWith(PREFIX));
}

/** The theme's element styles, sorted by tag, each light icon before its dark one. */
export function buildStyles(icons, legacy) {
    const byLoose = new Map();
    const byName = new Map();
    for (const key of icons.keys()) {
        byLoose.set(loose(key), key);
        const name = loose(withoutKind(key));
        // A service's own icon wins over a resource or group of the same name.
        if (!byName.has(name) || key.startsWith("Arch_")) {
            byName.set(name, key);
        }
    }
    const keyOf = new Map();
    const unmatched = [];
    for (const { tag, icon } of legacy) {
        if (keyOf.has(tag)) continue;
        const key = legacyKey(icon);
        const renamed = RENAMES[tag.slice(PREFIX.length)];
        // The 2020 names end some services in their abbreviation: `…-service-sqs`.
        const found = [
            renamed,
            key,
            byLoose.get(loose(key)),
            byName.get(loose(withoutKind(key))),
            byName.get(loose(key.replace(/-[a-z0-9]+$/, ""))),
        ].find((candidate) => icons.has(candidate));
        if (found) keyOf.set(tag, found);
        else unmatched.push(tag);
    }
    // Every icon also takes the tag its current name gives, as Structurizr would.
    for (const key of icons.keys()) {
        const tag = tagOf(key);
        if (!keyOf.has(tag)) keyOf.set(tag, key);
    }
    const styles = [...keyOf]
        .sort(([a], [b]) => a.localeCompare(b))
        .flatMap(([tag, key]) => {
            const { light, dark } = icons.get(key);
            const own = [];
            if (light) own.push({ tag, icon: dataUri(light) });
            if (dark) {
                own.push({ tag, icon: dataUri(dark), colorScheme: "Dark" });
            }
            return own;
        });
    return { styles, unmatched: [...new Set(unmatched)].sort() };
}

async function main() {
    const [dir, release] = process.argv.slice(2).filter((arg) => arg !== "--");
    if (!dir || !/^\d{4}-\d{2}-\d{2}$/.test(release ?? "")) {
        throw new Error(
            "usage: pnpm themes:aws <unzipped-icon-package> <release date, e.g. 2026-07-31>",
        );
    }
    const { styles, unmatched } = buildStyles(
        indexIcons(dir),
        await structurizrTags(),
    );
    const theme = {
        name: "Renderizr AWS",
        description: `Icons for the "${PREFIX}" tags of the aws provider style, with the tags of Structurizr's AWS themes: the AWS Architecture Icons release of ${release}, © Amazon Web Services, Inc. or its affiliates, unmodified (https://aws.amazon.com/architecture/icons/).`,
        elements: styles,
    };
    const output = new URL(`../themes/aws-${release}.json`, import.meta.url);
    writeFileSync(output, `${JSON.stringify(theme, null, 4)}\n`);
    process.stdout.write(
        `wrote ${styles.length} styles to themes/aws-${release}.json; ${unmatched.length} Structurizr tags have no icon in this release:\n${unmatched.join("\n")}\n`,
    );
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
