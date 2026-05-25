import { VisualizerPlugin } from './VisualizerPlugin.js';

export class CircularPlugin extends VisualizerPlugin {
    constructor() {
        super();
        this.name = 'circular';
        this.displayName = '环形频谱';
        this.version = '1.0.0';
        this.author = 'Visualizer Team';
        this.description = '放射状的环形频谱可视化效果';
        this.centerX = 0;
        this.centerY = 0;
        this.radius = 0;
        this.step = 0;
    }

    init(ctx, width, height) {
        super.init(ctx, width, height);
        this.calculateDimensions();
    }

    resize(width, height) {
        super.resize(width, height);
        this.calculateDimensions();
    }

    calculateDimensions() {
        this.centerX = this.width / 2;
        this.centerY = this.height / 2;
        this.radius = Math.min(this.width, this.height) * 0.3;
        this.step = (Math.PI * 2) / 1024;
    }

    render(audioData) {
        const { frequency, bufferLength } = audioData;
        const { ctx, centerX, centerY, radius, step } = this;

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius * 0.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0, 212, 255, 0.3)';
        ctx.lineWidth = 2;
        ctx.stroke();

        for (let i = 0; i < bufferLength; i++) {
            const value = frequency[i] / 255;
            const barLength = value * radius * 1.5;
            const angle = i * step - Math.PI / 2;

            const x1 = centerX + Math.cos(angle) * radius * 0.6;
            const y1 = centerY + Math.sin(angle) * radius * 0.6;
            const x2 = centerX + Math.cos(angle) * (radius * 0.6 + barLength);
            const y2 = centerY + Math.sin(angle) * (radius * 0.6 + barLength);

            const hue = (i / bufferLength) * 360;

            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.strokeStyle = `hsl(${hue}, 100%, 50%)`;
            ctx.lineWidth = 3;
            ctx.stroke();

            if (barLength > 10) {
                ctx.beginPath();
                ctx.arc(x2, y2, 3, 0, Math.PI * 2);
                ctx.fillStyle = `hsl(${hue}, 100%, 70%)`;
                ctx.fill();
            }
        }
    }

    getConfig() {
        return {
            radius: this.radius,
            centerX: this.centerX,
            centerY: this.centerY,
            barLengthMultiplier: 1.5
        };
    }
}
