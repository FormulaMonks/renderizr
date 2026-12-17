import assert from "node:assert/strict";
import { test } from "node:test";
import {
    buildStyles,
    dataUri,
    iconFile,
    legacyKey,
    tagOf,
} from "./aws-theme.js";

const SVG =
    '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"><g fill="#FFF"/></svg>';

test("iconFile keeps 64 service icons, 48 resource icons and 32 group icons", () => {
    assert.deepEqual(iconFile("Arch_AI/64/Arch_Amazon-Bedrock_64.svg"), {
        key: "Arch_Amazon-Bedrock",
        dark: false,
    });
    assert.equal(iconFile("Arch_AI/48/Arch_Amazon-Bedrock_48.svg"), undefined);
    assert.deepEqual(iconFile("Res_General-Icons/Res_Server_48_Dark.svg"), {
        key: "Res_Server",
        dark: true,
    });
    assert.deepEqual(iconFile("Res_General-Icons/Res_Server_48_Light.svg"), {
        key: "Res_Server",
        dark: false,
    });
    assert.deepEqual(
        iconFile("Architecture-Group-Icons_07312026/Region_32.svg"),
        { key: "Group_Region", dark: false },
    );
    assert.equal(iconFile("Arch_AI/64/Arch_Amazon-Bedrock_64.png"), undefined);
    assert.equal(
        iconFile("Architecture-Group-Icons_07312026/AWS-Cloud-logo_32.svg"),
        undefined,
    );
});

test("tagOf names a new icon the way Structurizr's 2023.01.31 theme does", () => {
    assert.equal(
        tagOf("Arch_Amazon-Bedrock-AgentCore"),
        "Amazon Web Services - Bedrock AgentCore",
    );
    assert.equal(tagOf("Arch_AWS-Shield"), "Amazon Web Services - Shield");
    assert.equal(
        tagOf("Res_AWS-IoT_Echo"),
        "Amazon Web Services - AWS IoT Echo",
    );
    assert.equal(
        tagOf("Res_Amazon-EventBridge_Scheduler"),
        "Amazon Web Services - EventBridge Scheduler",
    );
    assert.equal(
        tagOf("Arch-Category_Containers"),
        "Amazon Web Services - Category Containers",
    );
});

test("legacyKey reads the key out of a Structurizr theme's icon name", () => {
    assert.equal(
        legacyKey("Res_AWS-IoT_Sailboat _48_Light.png"),
        "Res_AWS-IoT_Sailboat",
    );
    assert.equal(legacyKey("Arch_Amazon-RDS_48.png"), "Arch_Amazon-RDS");
});

test("dataUri escapes the file and leaves its markup as it is", () => {
    const uri = dataUri(SVG);
    assert.match(uri, /^data:image\/svg\+xml,%3C\?xml/);
    assert.equal(decodeURIComponent(uri.slice(19)), SVG);
});

test("buildStyles keeps Structurizr's tags, adds new icons and pairs dark icons", () => {
    const icons = new Map([
        ["Arch_Amazon-RDS", { light: SVG }],
        ["Arch_Amazon-Bedrock", { light: SVG }],
        ["Arch_Amazon-Simple-Queue-Service", { light: SVG }],
        ["Res_Server", { light: SVG, dark: SVG.replace("FFF", "000") }],
    ]);
    const { styles, unmatched } = buildStyles(icons, [
        { tag: "Amazon Web Services - RDS", icon: "Arch_Amazon-RDS_48.png" },
        {
            tag: "Amazon Web Services - Simple Queue Service SQS",
            icon: "amazon-simple-queue-service-sqs.png",
        },
        {
            tag: "Amazon Web Services - Traditional server",
            icon: "traditional-server.png",
        },
        {
            tag: "Amazon Web Services - OpsWorks",
            icon: "Arch_AWS-OpsWorks_48.png",
        },
    ]);
    assert.deepEqual(
        styles.map(({ tag, colorScheme }) => [tag, colorScheme]),
        [
            ["Amazon Web Services - Bedrock", undefined],
            ["Amazon Web Services - RDS", undefined],
            ["Amazon Web Services - Server", undefined],
            ["Amazon Web Services - Server", "Dark"],
            ["Amazon Web Services - Simple Queue Service", undefined],
            ["Amazon Web Services - Simple Queue Service SQS", undefined],
            ["Amazon Web Services - Traditional server", undefined],
            ["Amazon Web Services - Traditional server", "Dark"],
        ],
    );
    assert.deepEqual(unmatched, ["Amazon Web Services - OpsWorks"]);
});
