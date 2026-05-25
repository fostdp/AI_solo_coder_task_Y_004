export class VisualizerPlugin {
    constructor() {
        this.name = 'base';
        this.displayName = '基础插件';
        this.version = '1.0.0';
        this.author = '';
        this.description = '可视化插件基类';
        this.isActive = false;
    }

    init(ctx, width, height) {
        this.ctx = ctx;
        this.width = width;
        this.height = height;
    }

    resize(width, height) {
        this.width = width;
        this.height = height;
    }

    activate() {
        this.isActive = true;
    }

    deactivate() {
        this.isActive = false;
    }

    render(audioData) {
        throw new Error('render() 方法必须由子类实现');
    }

    getConfig() {
        return {};
    }

    setConfig(config) {
    }

    destroy() {
        this.isActive = false;
        this.ctx = null;
    }

    getInfo() {
        return {
            name: this.name,
            displayName: this.displayName,
            version: this.version,
            author: this.author,
            description: this.description
        };
    }
}
