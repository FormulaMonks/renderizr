/**
 * The keys Structurizr v6.2.2 reads and writes (spec 7.2, ADR 17): edit mode's
 * writer drops any key missing here, as Structurizr does.
 */

// Jackson coerces a number or boolean to a string, and truncates a fraction for "int".

export const ROOT_TYPE = "Workspace";

export const STRUCTURIZR_TYPES = {
    Workspace: {
        configuration: "WorkspaceConfiguration",
        description: "value",
        documentation: "Documentation",
        id: "int",
        lastModifiedAgent: "value",
        lastModifiedDate: "value",
        lastModifiedUser: "value",
        model: "Model",
        name: "value",
        properties: { map: "value" },
        thumbnail: "value",
        version: "value",
        views: "ViewSet",
    },

    WorkspaceConfiguration: {
        scope: "enum:WorkspaceScope",
        users: ["User"],
        visibility: "enum:Visibility",
    },

    User: {
        role: "enum:Role",
        username: "value",
    },

    Documentation: {
        decisions: ["Decision"],
        images: ["Image"],
        sections: ["Section"],
    },

    Section: {
        content: "value",
        elementId: "value",
        filename: "value",
        format: "enum:Format",
        order: "int",
    },

    Decision: {
        content: "value",
        date: "value",
        elementId: "value",
        format: "enum:Format",
        id: "value",
        links: ["DecisionLink"],
        status: "value",
        title: "value",
    },

    DecisionLink: {
        description: "value",
        id: "value",
    },

    Image: {
        content: "value",
        name: "value",
        type: "value",
    },

    Model: {
        customElements: ["CustomElement"],
        deploymentNodes: ["DeploymentNode"],
        people: ["Person"],
        properties: { map: "value" },
        softwareSystems: ["SoftwareSystem"],
    },

    Person: {
        description: "value",
        group: "value",
        id: "value",
        name: "value",
        perspectives: ["Perspective"],
        properties: { map: "value" },
        relationships: ["Relationship"],
        tags: "value",
        url: "value", // an invalid URL fails the read
    },

    SoftwareSystem: {
        containers: ["Container"],
        description: "value",
        documentation: "Documentation",
        group: "value",
        id: "value",
        name: "value",
        perspectives: ["Perspective"],
        properties: { map: "value" },
        relationships: ["Relationship"],
        tags: "value",
        url: "value",
    },

    Container: {
        components: ["Component"],
        description: "value",
        documentation: "Documentation",
        group: "value",
        id: "value",
        name: "value",
        perspectives: ["Perspective"],
        properties: { map: "value" },
        relationships: ["Relationship"],
        tags: "value",
        technology: "value",
        url: "value",
    },

    Component: {
        description: "value",
        documentation: "Documentation",
        group: "value",
        id: "value",
        name: "value",
        perspectives: ["Perspective"],
        properties: { map: "value" },
        relationships: ["Relationship"],
        tags: "value",
        technology: "value",
        url: "value",
    },

    CustomElement: {
        description: "value",
        group: "value",
        id: "value",
        metadata: "value",
        name: "value",
        perspectives: ["Perspective"],
        properties: { map: "value" },
        relationships: ["Relationship"],
        tags: "value",
        url: "value",
    },

    DeploymentNode: {
        children: ["DeploymentNode"],
        containerInstances: ["ContainerInstance"],
        deploymentGroups: ["value"],
        description: "value",
        environment: "value",
        group: "value",
        id: "value",
        infrastructureNodes: ["InfrastructureNode"],
        instances: "value", // a string: a positive int, "a..b", "a..N" or "a..*", else the read fails
        name: "value",
        perspectives: ["Perspective"],
        properties: { map: "value" },
        relationships: ["Relationship"],
        softwareSystemInstances: ["SoftwareSystemInstance"],
        tags: "value",
        technology: "value",
        url: "value",
    },

    InfrastructureNode: {
        description: "value",
        environment: "value",
        group: "value",
        id: "value",
        name: "value",
        perspectives: ["Perspective"],
        properties: { map: "value" },
        relationships: ["Relationship"],
        tags: "value",
        technology: "value",
        url: "value",
    },

    // No "name": Structurizr ignores it on an instance.
    SoftwareSystemInstance: {
        deploymentGroups: ["value"],
        description: "value",
        environment: "value",
        group: "value",
        healthChecks: ["HttpHealthCheck"],
        id: "value",
        instanceId: "int",
        perspectives: ["Perspective"],
        properties: { map: "value" },
        relationships: ["Relationship"],
        softwareSystemId: "value",
        tags: "value",
        url: "value",
    },

    ContainerInstance: {
        containerId: "value",
        deploymentGroups: ["value"],
        description: "value",
        environment: "value",
        group: "value",
        healthChecks: ["HttpHealthCheck"],
        id: "value",
        instanceId: "int",
        perspectives: ["Perspective"],
        properties: { map: "value" },
        relationships: ["Relationship"],
        tags: "value",
        url: "value",
    },

    Relationship: {
        description: "value",
        destinationId: "value",
        id: "value",
        interactionStyle: "enum:InteractionStyle",
        linkedRelationshipId: "value",
        perspectives: ["Perspective"],
        properties: { map: "value" },
        sourceId: "value",
        tags: "value",
        technology: "value",
        url: "value",
    },

    Perspective: {
        description: "value",
        name: "value",
        url: "value",
        value: "value",
    },

    HttpHealthCheck: {
        headers: { map: "value" },
        interval: "int",
        name: "value",
        timeout: "int",
        url: "value",
    },

    ViewSet: {
        componentViews: ["ComponentView"],
        configuration: "Configuration",
        containerViews: ["ContainerView"],
        customViews: ["CustomView"],
        deploymentViews: ["DeploymentView"],
        dynamicViews: ["DynamicView"],
        filteredViews: ["FilteredView"],
        imageViews: ["ImageView"],
        systemContextViews: ["SystemContextView"],
        systemLandscapeViews: ["SystemLandscapeView"],
    },

    SystemLandscapeView: {
        animations: ["Animation"],
        automaticLayout: "AutomaticLayout",
        description: "value",
        dimensions: "Dimensions",
        elements: ["ElementView"],
        enterpriseBoundaryVisible: "value",
        generatedKey: "value",
        key: "value", // Structurizr replaces "/" with "_"
        order: "int",
        paperSize: "enum:PaperSize",
        properties: { map: "value" },
        relationships: ["RelationshipView"],
        softwareSystemId: "value",
        title: "value",
    },

    SystemContextView: {
        animations: ["Animation"],
        automaticLayout: "AutomaticLayout",
        description: "value",
        dimensions: "Dimensions",
        elements: ["ElementView"],
        enterpriseBoundaryVisible: "value",
        generatedKey: "value",
        key: "value",
        order: "int",
        paperSize: "enum:PaperSize",
        properties: { map: "value" },
        relationships: ["RelationshipView"],
        softwareSystemId: "value",
        title: "value",
    },

    ContainerView: {
        animations: ["Animation"],
        automaticLayout: "AutomaticLayout",
        description: "value",
        dimensions: "Dimensions",
        elements: ["ElementView"],
        externalSoftwareSystemBoundariesVisible: "value",
        generatedKey: "value",
        key: "value",
        order: "int",
        paperSize: "enum:PaperSize",
        properties: { map: "value" },
        relationships: ["RelationshipView"],
        softwareSystemId: "value",
        title: "value",
    },

    // No softwareSystemId: Structurizr ignores it on a component view.
    ComponentView: {
        animations: ["Animation"],
        automaticLayout: "AutomaticLayout",
        containerId: "value",
        description: "value",
        dimensions: "Dimensions",
        elements: ["ElementView"],
        externalContainerBoundariesVisible: "value",
        generatedKey: "value",
        key: "value",
        order: "int",
        paperSize: "enum:PaperSize",
        properties: { map: "value" },
        relationships: ["RelationshipView"],
        title: "value",
    },

    // No softwareSystemId: Structurizr ignores it on a dynamic view.
    DynamicView: {
        automaticLayout: "AutomaticLayout",
        description: "value",
        dimensions: "Dimensions",
        elementId: "value",
        elements: ["ElementView"],
        externalBoundariesVisible: "value",
        generatedKey: "value",
        key: "value",
        order: "int",
        paperSize: "enum:PaperSize",
        properties: { map: "value" },
        relationships: ["RelationshipView"],
        title: "value",
    },

    DeploymentView: {
        animations: ["Animation"],
        automaticLayout: "AutomaticLayout",
        description: "value",
        dimensions: "Dimensions",
        elements: ["ElementView"],
        environment: "value",
        generatedKey: "value",
        key: "value",
        order: "int",
        paperSize: "enum:PaperSize",
        properties: { map: "value" },
        relationships: ["RelationshipView"],
        softwareSystemId: "value",
        title: "value",
    },

    CustomView: {
        animations: ["Animation"],
        automaticLayout: "AutomaticLayout",
        description: "value",
        dimensions: "Dimensions",
        elements: ["ElementView"],
        generatedKey: "value",
        key: "value",
        order: "int",
        paperSize: "enum:PaperSize",
        properties: { map: "value" },
        relationships: ["RelationshipView"],
        softwareSystemId: "value",
        title: "value",
    },

    FilteredView: {
        baseViewKey: "value",
        description: "value",
        generatedKey: "value",
        key: "value",
        mode: "enum:FilterMode",
        order: "int",
        properties: { map: "value" },
        tags: ["value"],
        title: "value",
    },

    ImageView: {
        content: "value", // Structurizr validates and trims it
        contentDark: "value",
        contentLight: "value",
        contentType: "value",
        description: "value",
        elementId: "value",
        generatedKey: "value",
        key: "value",
        order: "int",
        properties: { map: "value" },
        title: "value",
    },

    ElementView: {
        id: "value",
        x: "int",
        y: "int",
    },

    RelationshipView: {
        description: "value",
        id: "value",
        jump: "value",
        order: "value", // a string, so Jackson reads 3 as "3"
        position: "int",
        properties: { map: "value" },
        response: "value",
        routing: "enum:Routing",
        url: "value",
        vertices: ["Vertex"],
    },

    Vertex: {
        x: "int",
        y: "int",
    },

    AutomaticLayout: {
        edgeSeparation: "int",
        nodeSeparation: "int",
        rankDirection: "enum:RankDirection", // an unknown value fails the read
        rankSeparation: "int",
        vertices: "value",
    },

    Dimensions: {
        height: "int",
        width: "int",
    },

    Animation: {
        elements: ["value"],
        order: "int",
        relationships: ["value"],
    },

    Configuration: {
        // structurizr-java 5, which `structurizr-cli` runs, still writes it.
        branding: "Branding",
        defaultView: "value",
        lastSavedView: "value",
        metadataSymbols: "enum:MetadataSymbols",
        properties: { map: "value" },
        styles: "Styles",
        terminology: "Terminology",
        themes: ["value"], // Structurizr keeps only installed themes and URLs
        viewSortOrder: "enum:ViewSortOrder",
    },

    Branding: {
        font: "Font",
        logo: "value",
    },
    Font: {
        name: "value",
        url: "value",
    },

    Styles: {
        elements: ["ElementStyle"], // input order and duplicates kept
        relationships: ["RelationshipStyle"],
    },

    ElementStyle: {
        background: "value", // an invalid color fails the read
        border: "enum:Border",
        color: "value",
        colorScheme: "enum:ColorScheme",
        description: "value",
        fontSize: "int",
        height: "int",
        icon: "value",
        iconPosition: "enum:IconPosition",
        metadata: "value",
        opacity: "int",
        properties: { map: "value" },
        shape: "enum:Shape",
        stroke: "value",
        strokeWidth: "int",
        tag: "value",
        width: "int",
    },

    RelationshipStyle: {
        color: "value", // an invalid color fails the read
        colorScheme: "enum:ColorScheme",
        dashed: "value",
        description: "value",
        fontSize: "int",
        jump: "value",
        metadata: "value",
        opacity: "int",
        position: "int",
        properties: { map: "value" },
        routing: "enum:Routing",
        style: "enum:LineStyle",
        tag: "value",
        thickness: "int",
        width: "int",
    },

    Terminology: {
        code: "value",
        component: "value",
        container: "value",
        deploymentNode: "value",
        enterprise: "value",
        infrastructureNode: "value",
        person: "value",
        relationship: "value",
        softwareSystem: "value",
    },
};

// Keys Structurizr computes on write and never reads.
export const STRUCTURIZR_COMPUTED_KEYS = {
    Section: { title: 'always ""' },
    SystemLandscapeView: { name: '"System Landscape View"' },
    SystemContextView: {
        name: '"System Context View: <software system name>"',
    },
    ContainerView: { name: '"Container View: <software system name>"' },
    ComponentView: {
        name: '"Component View: <software system name> - <container name>"',
    },
    DynamicView: {
        name: '"Dynamic View: <element name>", "Dynamic View: <system> - <container>" for a container, or "Dynamic View"',
    },
    DeploymentView: {
        name: '"Deployment View: <environment>" or "Deployment View: <software system> - <environment>"',
    },
    CustomView: { name: '"Custom View: " + title' },
    FilteredView: { name: '"Filtered: " + base view name' },
    ImageView: { name: "the view title" },
};

// Keys Structurizr reads under another name and never writes back.
export const STRUCTURIZR_READ_ALIASES = {
    ViewSet: {
        enterpriseContextViews:
            "replaces systemLandscapeViews (ViewSet.java:763-768)",
    },
    Configuration: {
        theme: "a single string, appended to themes (Configuration.java:50-53)",
    },
    SoftwareSystemInstance: {
        deploymentGroup:
            "string, becomes deploymentGroups: [it] (StaticStructureElementInstance.java:64-67)",
    },
    ContainerInstance: {
        deploymentGroup: "string, becomes deploymentGroups: [it]",
    },
    // Not an alias: a misnamed setter in Structurizr reads it.
    ComponentView: {
        externalSoftwareSystemBoundariesVisible:
            "sets externalContainerBoundariesVisible",
    },
};

export const STRUCTURIZR_ENUMS = {
    WorkspaceScope: ["Landscape", "SoftwareSystem"],
    Visibility: ["Private", "Public"],
    Role: ["ReadWrite", "ReadOnly"],
    Format: ["Markdown", "AsciiDoc"],
    InteractionStyle: ["Synchronous", "Asynchronous"],
    PaperSize: [
        "A6_Portrait",
        "A6_Landscape",
        "A5_Portrait",
        "A5_Landscape",
        "A4_Portrait",
        "A4_Landscape",
        "A3_Portrait",
        "A3_Landscape",
        "A2_Portrait",
        "A2_Landscape",
        "A1_Portrait",
        "A1_Landscape",
        "A0_Portrait",
        "A0_Landscape",
        "Letter_Portrait",
        "Letter_Landscape",
        "Legal_Portrait",
        "Legal_Landscape",
        "Slide_4_3",
        "Slide_16_9",
        "Slide_16_10",
    ],
    Routing: ["Direct", "Curved", "Orthogonal"],
    RankDirection: ["TopBottom", "BottomTop", "LeftRight", "RightLeft"],
    FilterMode: ["Include", "Exclude"],
    MetadataSymbols: [
        "SquareBrackets",
        "RoundBrackets",
        "CurlyBrackets",
        "AngleBrackets",
        "DoubleAngleBrackets",
        "None",
    ],
    ViewSortOrder: ["Default", "Type", "Key"],
    ColorScheme: ["Light", "Dark"],
    Shape: [
        "Box",
        "RoundedBox",
        "Circle",
        "Ellipse",
        "Hexagon",
        "Diamond",
        "Cylinder",
        "Bucket",
        "Pipe",
        "Person",
        "Robot",
        "Folder",
        "WebBrowser",
        "Window",
        "Terminal",
        "Shell",
        "MobileDevicePortrait",
        "MobileDeviceLandscape",
        "Component",
    ],
    Border: ["Solid", "Dashed", "Dotted"],
    LineStyle: ["Dashed", "Dotted", "Solid"],
    IconPosition: ["Top", "Bottom", "Left"],
    // structurizr-java 5 only.
    AutomaticLayoutImplementation: ["Graphviz", "Dagre"],
};

/*
 * Structurizr writes a view's `name` and a section's `title`, and structurizr-java 5
 * still writes `implementation` and `applied`: the writer keeps them as found.
 */
for (const type of [
    "SystemLandscapeView",
    "SystemContextView",
    "ContainerView",
    "ComponentView",
    "DynamicView",
    "DeploymentView",
    "CustomView",
    "FilteredView",
    "ImageView",
]) {
    STRUCTURIZR_TYPES[type].name = "value";
}
STRUCTURIZR_TYPES.Section.title = "value";
STRUCTURIZR_TYPES.AutomaticLayout.implementation =
    "enum:AutomaticLayoutImplementation";
STRUCTURIZR_TYPES.AutomaticLayout.applied = "value";

// How Structurizr's Jackson mapper reads and writes a workspace:
// https://github.com/FormulaMonks/renderizr/issues/436#issuecomment-7786625352
