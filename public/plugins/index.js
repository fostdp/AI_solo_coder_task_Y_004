import { VisualizerPlugin } from './VisualizerPlugin.js';
import { PluginManager } from './PluginManager.js';
import { SpectrumPlugin } from './SpectrumPlugin.js';
import { WaveformPlugin } from './WaveformPlugin.js';
import { WaterfallPlugin } from './WaterfallPlugin.js';
import { ParticlesPlugin } from './ParticlesPlugin.js';
import { CircularPlugin } from './CircularPlugin.js';

export function createPluginManager(canvas) {
    const manager = new PluginManager();
    manager.init(canvas);

    manager.register(new SpectrumPlugin());
    manager.register(new WaveformPlugin());
    manager.register(new WaterfallPlugin());
    manager.register(new ParticlesPlugin());
    manager.register(new CircularPlugin());

    return manager;
}

export function createPluginRegistry() {
    return {
        BasePlugin: VisualizerPlugin,
        PluginManager: PluginManager,
        
        registerAll(manager) {
            manager.register(new SpectrumPlugin());
            manager.register(new WaveformPlugin());
            manager.register(new WaterfallPlugin());
            manager.register(new ParticlesPlugin());
            manager.register(new CircularPlugin());
            return this;
        },

        availablePlugins: [
            { name: 'spectrum', cls: SpectrumPlugin },
            { name: 'waveform', cls: WaveformPlugin },
            { name: 'waterfall', cls: WaterfallPlugin },
            { name: 'particles', cls: ParticlesPlugin },
            { name: 'circular', cls: CircularPlugin }
        ]
    };
}

export {
    VisualizerPlugin,
    PluginManager,
    SpectrumPlugin,
    WaveformPlugin,
    WaterfallPlugin,
    ParticlesPlugin,
    CircularPlugin
};
