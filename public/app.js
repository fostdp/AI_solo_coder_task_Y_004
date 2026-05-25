import { createPluginManager } from './plugins/index.js';

class AudioVisualizer {
    constructor() {
        this.audioContext = null;
        this.analyser = null;
        this.isRecording = false;
        this.isSaving = false;
        this.pluginManager = null;
        
        this.init();
    }

    init() {
        const canvas = document.getElementById('visualizer');
        
        this.pluginManager = createPluginManager(canvas);
        
        this.initModeButtons();
        this.initEvents();
        this.loadGallery();
    }

    initModeButtons() {
        const plugins = this.pluginManager.getPluginList();
        const container = document.querySelector('.controls');
        const startBtn = document.getElementById('startBtn');
        
        plugins.forEach(plugin => {
            const btn = document.createElement('button');
            btn.className = `btn btn-secondary ${plugin.name === 'spectrum' ? 'active' : ''}`;
            btn.dataset.mode = plugin.name;
            btn.textContent = plugin.displayName;
            btn.title = plugin.description;
            container.insertBefore(btn, document.getElementById('screenshotBtn'));
        });
    }

    initEvents() {
        document.getElementById('startBtn').addEventListener('click', () => this.toggleAudio());
        
        document.querySelectorAll('[data-mode]').forEach(btn => {
            btn.addEventListener('click', (e) => this.switchMode(e.target.dataset.mode));
        });

        document.getElementById('screenshotBtn').addEventListener('click', () => this.takeScreenshot());
        document.getElementById('refreshGallery').addEventListener('click', () => this.loadGallery());
        
        document.querySelector('.modal-close').addEventListener('click', () => {
            document.getElementById('imageModal').classList.remove('show');
        });
        
        document.getElementById('imageModal').addEventListener('click', (e) => {
            if (e.target.id === 'imageModal') {
                document.getElementById('imageModal').classList.remove('show');
            }
        });
    }

    switchMode(modeName) {
        try {
            document.querySelectorAll('[data-mode]').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.mode === modeName);
            });
            
            this.pluginManager.activatePlugin(modeName);
            this.showNotification(`已切换到: ${this.pluginManager.getActivePlugin().getInfo().displayName}`, 'success');
        } catch (error) {
            console.error('切换模式失败:', error);
            this.showNotification('模式切换失败', 'error');
        }
    }

    async toggleAudio() {
        if (this.isRecording) {
            this.stopAudio();
        } else {
            await this.startAudio();
        }
    }

    async startAudio() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 2048;
            this.analyser.smoothingTimeConstant = 0.8;
            
            const source = this.audioContext.createMediaStreamSource(stream);
            source.connect(this.analyser);
            
            this.pluginManager.setAudioAnalyser(this.analyser);
            this.pluginManager.activatePlugin('spectrum');
            this.pluginManager.startRender();
            
            this.isRecording = true;
            document.getElementById('startBtn').textContent = '停止采集';
            document.getElementById('status').textContent = '正在采集音频...';
            document.getElementById('status').classList.add('recording');
            
            this.showNotification('音频采集已开始！', 'success');
        } catch (error) {
            console.error('获取麦克风失败:', error);
            this.showNotification('无法访问麦克风，请检查权限设置', 'error');
        }
    }

    stopAudio() {
        this.pluginManager.stopRender();
        this.pluginManager.clearCanvas();
        
        if (this.audioContext) {
            this.audioContext.close();
            this.audioContext = null;
        }
        
        this.analyser = null;
        this.isRecording = false;
        
        document.getElementById('startBtn').textContent = '开始采集音频';
        document.getElementById('status').textContent = '等待开始...';
        document.getElementById('status').classList.remove('recording');
        
        this.showNotification('音频采集已停止', 'success');
    }

    async takeScreenshot() {
        if (!this.isRecording) {
            this.showNotification('请先开始音频采集', 'error');
            return;
        }
        
        if (this.isSaving) {
            this.showNotification('正在保存中，请稍候...', 'error');
            return;
        }
        
        this.isSaving = true;
        
        try {
            const maxSizeKB = 500;
            let quality = 0.8;
            let imageData;
            const canvas = document.getElementById('visualizer');
            
            do {
                imageData = canvas.toDataURL('image/jpeg', quality);
                const base64Length = imageData.length - 'data:image/jpeg;base64,'.length;
                const sizeKB = (base64Length * 3) / 4 / 1024;
                
                if (sizeKB <= maxSizeKB) {
                    break;
                }
                
                quality -= 0.1;
                
                if (quality < 0.3) {
                    throw new Error('图片过大，无法压缩到合理大小');
                }
            } while (true);
            
            const currentMode = this.pluginManager.getActivePluginName();
            
            const response = await fetch('/api/gallery', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    image_data: imageData,
                    visualization_mode: currentMode
                }),
                signal: AbortSignal.timeout(10000)
            });
            
            const result = await response.json();
            
            if (result.success) {
                this.showNotification('截图已保存到画廊！', 'success');
                this.loadGallery();
            } else {
                this.showNotification('保存失败: ' + result.error, 'error');
            }
        } catch (error) {
            console.error('保存截图失败:', error);
            if (error.name === 'TimeoutError') {
                this.showNotification('请求超时，请稍后重试', 'error');
            } else {
                this.showNotification(error.message || '保存失败，请检查服务器连接', 'error');
            }
        } finally {
            this.isSaving = false;
        }
    }

    async loadGallery() {
        try {
            const response = await fetch('/api/gallery');
            const result = await response.json();
            
            const grid = document.getElementById('galleryGrid');
            
            if (result.images.length === 0) {
                grid.innerHTML = '<div class="empty-gallery">暂无作品，点击"截图保存"创建你的第一个可视化作品吧！</div>';
                return;
            }
            
            const pluginList = this.pluginManager.getPluginList();
            const modeNames = {};
            pluginList.forEach(p => {
                modeNames[p.name] = p.displayName;
            });
            
            grid.innerHTML = result.images.map(img => {
                const date = new Date(img.created_at).toLocaleString('zh-CN');
                return `
                    <div class="gallery-item" data-id="${img.id}">
                        <img src="${img.image_data}" alt="可视化作品" onclick="visualizer.openImage('${img.image_data}')">
                        <button class="gallery-item-delete" onclick="visualizer.deleteImage(${img.id})">&times;</button>
                        <div class="gallery-item-info">
                            <span class="gallery-item-mode">${modeNames[img.visualization_mode] || img.visualization_mode}</span>
                            <span class="gallery-item-date">${date}</span>
                        </div>
                    </div>
                `;
            }).join('');
            
        } catch (error) {
            console.error('加载画廊失败:', error);
            document.getElementById('galleryGrid').innerHTML = '<div class="empty-gallery">加载画廊失败</div>';
        }
    }

    async deleteImage(id) {
        if (!confirm('确定要删除这张图片吗？')) return;
        
        try {
            const response = await fetch(`/api/gallery/${id}`, {
                method: 'DELETE'
            });
            
            const result = await response.json();
            
            if (result.success) {
                this.showNotification('图片已删除', 'success');
                this.loadGallery();
            } else {
                this.showNotification('删除失败: ' + result.error, 'error');
            }
        } catch (error) {
            console.error('删除图片失败:', error);
            this.showNotification('删除失败', 'error');
        }
    }

    openImage(src) {
        document.getElementById('modalImage').src = src;
        document.getElementById('imageModal').classList.add('show');
    }

    showNotification(message, type) {
        const notification = document.getElementById('notification');
        notification.textContent = message;
        notification.className = `notification ${type}`;
        notification.classList.add('show');
        
        setTimeout(() => {
            notification.classList.remove('show');
        }, 3000);
    }
}

const visualizer = new AudioVisualizer();
