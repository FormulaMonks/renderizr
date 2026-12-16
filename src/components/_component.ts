/** The base every vanilla component extends. */

export default abstract class Component {
    constructor(public element: HTMLElement | null) {
        this.element = element;
    }

    abstract render(): void;
    /** Must remove every event listener `render` added. */
    abstract clear(): void;
}
