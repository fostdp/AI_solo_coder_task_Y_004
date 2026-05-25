import { VisualizerPlugin } from './VisualizerPlugin.js';

export class WaterfallPlugin extends VisualizerPlugin {
    constructor() {
        super();
        this.name = 'waterfall';
        this.displayName = '频谱瀑布';
        this.version = '1.0.0';
        this.author = 'Visualizer Team';
        this.description = '滚动的频谱热力图效果，展示频率随时间的变化';
        this.waterfallData = [];
        this.pixelWidth = 0;
    }

    init(ctx, width, height) {
        super.init(ctx, width, height);
        this.pixelWidth = this.width / 1024;
        this.waterfallData = [];
    }

    resize(width, height) {
        super.resize(width, height);
        this.pixelWidth = this.width / 1024;
    }

    activate() {
        super.activate();
        this.waterfallData = [];
    }

    deactivate() {
        super.deactivate();
        this.waterfallData = [];
    }

    render(audioData) {
        const { frequency, bufferLength } = audioData;
        const { ctx, width, height, waterfallData, pixelWidth } = this;

        const row = new Uint8Array(bufferLength);
        for (let i = 0; i < bufferLength; i++) {
            row[i] = frequency[i];
        }

        waterfallData.unshift(row);
        if (waterfallData.length > height) {
            waterfallData.pop();
        }

        for (let y = 0; y < waterfallData.length; y++) {
            for (let x = 0; x < bufferLength; x++) {
                const value = waterfallData[y][x];
                const hue = (value / 255) * 60;
                const lightness = (value / 255) * 50 + 20;

                ctx.fillStyle = `hsl(${240 + hue}, 100%, ${lightness}%)`;
                ctx.fillRect(x * pixelWidth, y, pixelWidth + 1, 1);
            }
        }
    }

    getConfig() {
        return {
            maxHistory: this.height,
            pixelWidth: this.pixelWidth,
            colorRange: 'blue_to_red'
        };
    }
}
