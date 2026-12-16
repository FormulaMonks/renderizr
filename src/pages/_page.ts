/** The base of every page: a container and the components it renders. */
import type Component from "../components/_component";

export default abstract class Page {
    name: string = this.constructor.name;
    components: Map<string, Component> = new Map<string, Component>();

    constructor(
        public container: HTMLElement | null,
        name: string,
    ) {
        this.name = name;
    }

    getContainer(): HTMLElement | null {
        return this.container;
    }

    setContainer(container: HTMLElement) {
        this.container = container;

        return this;
    }

    addComponent<C extends Component>(component: C): C {
        this.components.set(component.constructor.name, component);

        return component;
    }

    renderAllComponents(): void {
        for (const component of this.components.values()) {
            component.render();
        }
    }

    removeAllComponents(): void {
        for (const component of this.components.values()) {
            component.clear();
        }
    }

    abstract render(): void;

    abstract clear(): void;
}
