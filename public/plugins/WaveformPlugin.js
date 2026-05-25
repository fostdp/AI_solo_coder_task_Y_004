import { VisualizerPlugin } from './VisualizerPlugin.js';

export class WaveformPlugin extends VisualizerPlugin {
    constructor() {
        super();
        this.name = 'waveform';
        this.displayName = '波形图';
        this.version = '1.0.0';
        this.author = 'Visualizer Team';
        this.description = '实时音频波形可视化效果';
        this.sliceWidth = 0;
    }

    init(ctx, width, height) {
        super.init(ctx, width, height);
        this.calculateSliceWidth();
    }

    resize(width, height) {
        super.resize(width, height);
        this.calculateSliceWidth();
    }

    calculateSliceWidth() {
        this.sliceWidth = this.width / 1024;
    }

    render(audioData) {
        const { timeDomain, bufferLength } = audioData;
        const { ctx, width, height, sliceWidth } = this;

        ctx.lineWidth = 3;
        ctx.strokeStyle = '#00d4ff';
        ctx.beginPath();

        let x = 0;
        for (let i = 0; i < bufferLength; i++) {
            const v = timeDomain[i] / 128.0;
            const y = (v * height) / 2;

            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }

            x += sliceWidth;
        }

        ctx.lineTo(width, height / 2);
        ctx.stroke();

        ctx.shadowBlur = 20;
        ctx.shadowColor = '#00d4ff';
        ctx.stroke();
        ctx.shadowBlur = 0;
    }

    getConfig() {
        return {
            sliceWidth: this.sliceWidth,
            lineColor: '#00d4ff',
            lineWidth: 3,
            glowEnabled: true
        };
    }
}
