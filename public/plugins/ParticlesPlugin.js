import { VisualizerPlugin } from './VisualizerPlugin.js';

export class ParticlesPlugin extends VisualizerPlugin {
    constructor() {
        super();
        this.name = 'particles';
        this.displayName = '粒子跳动';
        this.version = '1.0.0';
        this.author = 'Visualizer Team';
        this.description = '随音乐节奏跳动的彩色粒子效果';
        this.particles = [];
        this.centerX = 0;
        this.centerY = 0;
    }

    init(ctx, width, height) {
        super.init(ctx, width, height);
        this.centerX = width / 2;
        this.centerY = height / 2;
        this.particles = [];
    }

    resize(width, height) {
        super.resize(width, height);
        this.centerX = width / 2;
        this.centerY = height / 2;
    }

    activate() {
        super.activate();
        this.particles = [];
    }

    deactivate() {
        super.deactivate();
        this.particles = [];
    }

    render(audioData) {
        const { frequency, bufferLength } = audioData;
        const { ctx, width, height, particles, centerX, centerY } = this;

        const avgAmplitude = frequency.reduce((a, b) => a + b, 0) / bufferLength;
        const particleCount = Math.floor(avgAmplitude / 5) + 10;

        while (particles.length < particleCount) {
            particles.push({
                x: centerX,
                y: centerY,
                vx: (Math.random() - 0.5) * 8,
                vy: (Math.random() - 0.5) * 8,
                size: Math.random() * 5 + 2,
                life: 1,
                hue: Math.random() * 360
            });
        }

        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            const freqIndex = Math.floor(Math.random() * bufferLength);
            const freqValue = frequency[freqIndex] / 255;

            p.x += p.vx * (1 + freqValue * 2);
            p.y += p.vy * (1 + freqValue * 2);
            p.life -= 0.01;
            p.size *= 0.99;

            if (p.life <= 0 || p.size < 0.5) {
                particles.splice(i, 1);
                continue;
            }

            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fillStyle = `hsla(${p.hue}, 100%, 60%, ${p.life})`;
            ctx.fill();
        }
    }

    getConfig() {
        return {
            maxParticles: 200,
            particleSpeed: 8,
            lifeDecay: 0.01,
            colorMode: 'random_hue'
        };
    }
}
