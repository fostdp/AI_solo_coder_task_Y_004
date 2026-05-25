import { VisualizerPlugin } from './VisualizerPlugin.js';

export class SpectrumPlugin extends VisualizerPlugin {
    constructor() {
        super();
        this.name = 'spectrum';
        this.displayName = '频谱图';
        this.version = '1.0.0';
        this.author = 'Visualizer Team';
        this.description = '经典的柱状频谱可视化效果';
        this.barWidth = 0;
    }

    init(ctx, width, height) {
        super.init(ctx, width, height);
        this.calculateBarWidth();
    }

    resize(width, height) {
        super.resize(width, height);
        this.calculateBarWidth();
    }

    calculateBarWidth() {
        this.barWidth = (this.width / 1024) * 2.5;
    }

    render(audioData) {
        const { frequency, bufferLength } = audioData;
        const { ctx, width, height, barWidth } = this;

        let x = 0;
        for (let i = 0; i < bufferLength; i++) {
            const barHeight = (frequency[i] / 255) * height * 0.8;
            const hue = (i / bufferLength) * 360;
            
            ctx.fillStyle = `hsl(${hue}, 100%, 50%)`;
            ctx.fillRect(x, height - barHeight, barWidth - 1, barHeight);
            
            x += barWidth;
            if (x > width) break;
        }
    }

    getConfig() {
        return {
            barWidth: this.barWidth,
            colorMode: 'hue'
        };
    }
}
