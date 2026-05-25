export class PluginManager {
    constructor() {
        this.plugins = new Map();
        this.activePlugin = null;
        this.analyser = null;
        this.dataArray = null;
        this.timeDataArray = null;
        this.bufferLength = 0;
        this.isRunning = false;
        this.animationId = null;
        this.lastFrameTime = 0;
        this.targetFPS = 60;
        this.frameInterval = 1000 / this.targetFPS;
        this.offscreenCanvas = null;
        this.offscreenCtx = null;
        this.ctx = null;
        this.width = 0;
        this.height = 0;
        this.onModeChange = null;
    }

    init(canvas) {
        const pixelRatio = window.devicePixelRatio || 1;
        this.width = canvas.clientWidth;
        this.height = canvas.clientHeight;
        
        canvas.width = this.width * pixelRatio;
        canvas.height = this.height * pixelRatio;
        
        this.ctx = canvas.getContext('2d', { alpha: false });
        this.ctx.scale(pixelRatio, pixelRatio);
        
        this.offscreenCanvas = document.createElement('canvas');
        this.offscreenCanvas.width = canvas.width;
        this.offscreenCanvas.height = canvas.height;
        this.offscreenCtx = this.offscreenCanvas.getContext('2d', { alpha: false });
        this.offscreenCtx.scale(pixelRatio, pixelRatio);
        
        window.addEventListener('resize', () => this.handleResize(canvas));
    }

    handleResize(canvas) {
        const pixelRatio = window.devicePixelRatio || 1;
        this.width = canvas.clientWidth;
        this.height = canvas.clientHeight;
        
        canvas.width = this.width * pixelRatio;
        canvas.height = this.height * pixelRatio;
        
        this.ctx.scale(pixelRatio, pixelRatio);
        
        this.offscreenCanvas.width = canvas.width;
        this.offscreenCanvas.height = canvas.height;
        this.offscreenCtx.scale(pixelRatio, pixelRatio);
        
        if (this.activePlugin) {
            this.activePlugin.resize(this.width, this.height);
        }
    }

    register(plugin) {
        const info = plugin.getInfo();
        if (this.plugins.has(info.name)) {
            console.warn(`插件 ${info.name} 已注册，将被覆盖`);
        }
        
        plugin.init(this.offscreenCtx, this.width, this.height);
        this.plugins.set(info.name, plugin);
        
        console.log(`✅ 插件已注册: ${info.displayName} (${info.name})`);
        return this;
    }

    unregister(pluginName) {
        const plugin = this.plugins.get(pluginName);
        if (plugin) {
            if (this.activePlugin === plugin) {
                this.deactivatePlugin();
            }
            plugin.destroy();
            this.plugins.delete(pluginName);
            console.log(`❌ 插件已卸载: ${pluginName}`);
        }
        return this;
    }

    getPlugin(pluginName) {
        return this.plugins.get(pluginName);
    }

    getAllPlugins() {
        return Array.from(this.plugins.values());
    }

    getPluginList() {
        return Array.from(this.plugins.values()).map(plugin => plugin.getInfo());
    }

    setAudioAnalyser(analyser) {
        this.analyser = analyser;
        this.bufferLength = analyser.frequencyBinCount;
        this.dataArray = new Uint8Array(this.bufferLength);
        this.timeDataArray = new Uint8Array(this.bufferLength);
    }

    activatePlugin(pluginName) {
        const plugin = this.plugins.get(pluginName);
        if (!plugin) {
            throw new Error(`插件 ${pluginName} 未找到`);
        }
        
        if (this.activePlugin) {
            this.activePlugin.deactivate();
        }
        
        this.offscreenCtx.fillStyle = '#000';
        this.offscreenCtx.fillRect(0, 0, this.width, this.height);
        this.ctx.drawImage(this.offscreenCanvas, 0, 0);
        
        this.activePlugin = plugin;
        plugin.activate();
        
        if (this.onModeChange) {
            this.onModeChange(pluginName);
        }
        
        console.log(`🎨 激活插件: ${plugin.getInfo().displayName}`);
        return this;
    }

    deactivatePlugin() {
        if (this.activePlugin) {
            this.activePlugin.deactivate();
            this.activePlugin = null;
        }
        return this;
    }

    getActivePlugin() {
        return this.activePlugin;
    }

    getActivePluginName() {
        return this.activePlugin ? this.activePlugin.getInfo().name : null;
    }

    startRender() {
        if (this.isRunning) return;
        
        this.isRunning = true;
        this.lastFrameTime = performance.now();
        this.renderLoop();
        console.log('▶️  渲染循环已启动');
    }

    stopRender() {
        this.isRunning = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
        console.log('⏹️  渲染循环已停止');
    }

    renderLoop(currentTime) {
        if (!this.isRunning) return;
        
        const elapsed = currentTime - this.lastFrameTime;
        
        if (elapsed >= this.frameInterval && this.activePlugin && this.analyser) {
            this.lastFrameTime = currentTime - (elapsed % this.frameInterval);
            
            this.analyser.getByteFrequencyData(this.dataArray);
            this.analyser.getByteTimeDomainData(this.timeDataArray);
            
            const audioData = {
                frequency: this.dataArray,
                timeDomain: this.timeDataArray,
                bufferLength: this.bufferLength,
                sampleRate: this.analyser.context.sampleRate,
                timestamp: currentTime
            };
            
            this.offscreenCtx.fillStyle = '#000';
            this.offscreenCtx.fillRect(0, 0, this.width, this.height);
            
            this.activePlugin.render(audioData);
            
            this.ctx.drawImage(this.offscreenCanvas, 0, 0);
        }
        
        this.animationId = requestAnimationFrame((t) => this.renderLoop(t));
    }

    clearCanvas() {
        this.offscreenCtx.fillStyle = '#000';
        this.offscreenCtx.fillRect(0, 0, this.width, this.height);
        this.ctx.drawImage(this.offscreenCanvas, 0, 0);
    }

    destroy() {
        this.stopRender();
        this.plugins.forEach(plugin => plugin.destroy());
        this.plugins.clear();
        this.activePlugin = null;
        this.analyser = null;
        this.dataArray = null;
        this.timeDataArray = null;
    }
}
