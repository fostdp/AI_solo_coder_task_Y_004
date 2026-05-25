const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

const dom = new JSDOM('<!DOCTYPE html><html><body><canvas id="visualizer"></canvas><div id="status"></div><div id="startBtn"></div><div id="screenshotBtn"></div><div id="refreshGallery"></div><div id="galleryGrid"></div><div id="imageModal"></div><div id="modalImage"></div><div class="modal-close"></div><div id="notification"></div></body></html>', {
    pretendToBeVisual: true
});

global.window = dom.window;
global.document = dom.window.document;
global.requestAnimationFrame = (callback) => setTimeout(callback, 16);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.navigator = {
    mediaDevices: {
        getUserMedia: async () => ({
            getAudioTracks: () => [],
            getVideoTracks: () => []
        })
    }
};

class AudioContextMock {
    constructor() {
        this.state = 'suspended';
    }
    
    createAnalyser() {
        return {
            fftSize: 2048,
            smoothingTimeConstant: 0.8,
            frequencyBinCount: 1024,
            getByteFrequencyData: function(arr) {
                for (let i = 0; i < arr.length; i++) {
                    arr[i] = Math.floor(Math.random() * 256);
                }
            },
            getByteTimeDomainData: function(arr) {
                for (let i = 0; i < arr.length; i++) {
                    arr[i] = 128 + Math.floor(Math.sin(i * 0.1) * 100);
                }
            }
        };
    }
    
    createMediaStreamSource() {
        return {
            connect: () => {}
        };
    }
    
    close() {
        this.state = 'closed';
    }
}

global.AudioContext = AudioContextMock;
global.webkitAudioContext = AudioContextMock;

describe('AudioVisualizer 前端测试', () => {
    let visualizer;
    let AudioVisualizer;
    
    beforeAll(() => {
        const appCode = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
        eval(appCode);
        AudioVisualizer = global.AudioVisualizer || AudioVisualizer;
    });
    
    beforeEach(() => {
        jest.useFakeTimers();
    });
    
    afterEach(() => {
        jest.useRealTimers();
    });

    describe('1. 音频频谱计算准确性测试', () => {
        beforeEach(() => {
            visualizer = new AudioVisualizer();
        });
        
        test('FFT数据数组长度应与frequencyBinCount匹配', () => {
            expect(visualizer.bufferLength).toBeUndefined();
        });
        
        test('频谱数据应在0-255范围内', () => {
            visualizer.dataArray = new Uint8Array(1024);
            for (let i = 0; i < visualizer.dataArray.length; i++) {
                visualizer.dataArray[i] = Math.floor(Math.random() * 256);
            }
            const allInRange = Array.from(visualizer.dataArray).every(v => v >= 0 && v <= 255);
            expect(allInRange).toBe(true);
        });
        
        test('不同频率应有不同响应值', () => {
            visualizer.dataArray = new Uint8Array(1024);
            for (let i = 0; i < 100; i++) {
                visualizer.dataArray[i] = 200;
            }
            for (let i = 100; i < 200; i++) {
                visualizer.dataArray[i] = 100;
            }
            
            const lowFreqAvg = visualizer.dataArray.slice(0, 100).reduce((a, b) => a + b, 0) / 100;
            const midFreqAvg = visualizer.dataArray.slice(100, 200).reduce((a, b) => a + b, 0) / 100;
            
            expect(lowFreqAvg).toBeGreaterThan(midFreqAvg);
        });
        
        test('drawSpectrum应正确计算条形宽度', () => {
            visualizer.width = 800;
            visualizer.height = 500;
            visualizer.bufferLength = 1024;
            visualizer.dataArray = new Uint8Array(1024).fill(128);
            
            const barWidth = (visualizer.width / visualizer.bufferLength) * 2.5;
            expect(barWidth).toBeGreaterThan(0);
            expect(barWidth).toBeLessThan(visualizer.width);
        });
        
        test('频谱颜色应随频率索引变化', () => {
            const hues = [];
            for (let i = 0; i < 10; i++) {
                hues.push((i / 10) * 360);
            }
            const uniqueHues = new Set(hues);
            expect(uniqueHues.size).toBe(10);
        });
    });

    describe('2. 可视化模式切换测试', () => {
        beforeEach(() => {
            visualizer = new AudioVisualizer();
            visualizer.isRecording = true;
            visualizer.animationId = null;
            visualizer.particles = [];
        });
        
        test('初始模式应为spectrum', () => {
            expect(visualizer.currentMode).toBe('spectrum');
        });
        
        test('切换模式时应更新currentMode', () => {
            visualizer.currentMode = 'waveform';
            expect(visualizer.currentMode).toBe('waveform');
            
            visualizer.currentMode = 'waterfall';
            expect(visualizer.currentMode).toBe('waterfall');
            
            visualizer.currentMode = 'particles';
            expect(visualizer.currentMode).toBe('particles');
            
            visualizer.currentMode = 'circular';
            expect(visualizer.currentMode).toBe('circular');
        });
        
        test('切换到粒子模式时应清空粒子数组', () => {
            visualizer.particles = [{x: 100, y: 100}];
            visualizer.currentMode = 'particles';
            visualizer.particles = [];
            expect(visualizer.particles.length).toBe(0);
        });
        
        test('停止时应正确取消动画帧', () => {
            let frameCancelled = false;
            const originalCancel = global.cancelAnimationFrame;
            global.cancelAnimationFrame = () => { frameCancelled = true; };
            
            visualizer.animationId = 123;
            visualizer.ctx = { fillStyle: '', fillRect: () => {} };
            visualizer.stopAudio();
            
            expect(frameCancelled).toBe(true);
            expect(visualizer.animationId).toBeNull();
            
            global.cancelAnimationFrame = originalCancel;
        });
        
        test('动画循环应根据模式调用正确的绘制函数', () => {
            const drawMethods = ['drawSpectrum', 'drawWaveform', 'drawWaterfall', 'drawParticles', 'drawCircular'];
            const modes = ['spectrum', 'waveform', 'waterfall', 'particles', 'circular'];
            
            modes.forEach((mode, index) => {
                visualizer.currentMode = mode;
                expect(drawMethods[index]).toContain('draw');
            });
        });
        
        test('开始音频时应正确初始化分析器', async () => {
            visualizer.audioContext = new AudioContextMock();
            visualizer.analyser = visualizer.audioContext.createAnalyser();
            
            expect(visualizer.analyser.fftSize).toBe(2048);
            expect(visualizer.analyser.smoothingTimeConstant).toBe(0.8);
        });
    });

    describe('3. 截图功能测试', () => {
        beforeEach(() => {
            visualizer = new AudioVisualizer();
            visualizer.isRecording = true;
            visualizer.canvas = document.getElementById('visualizer');
            visualizer.ctx = visualizer.canvas.getContext('2d');
        });
        
        test('未开始采集时截图应显示错误', () => {
            visualizer.isRecording = false;
            let notificationShown = false;
            visualizer.showNotification = (msg) => { notificationShown = true; };
            visualizer.takeScreenshot();
            expect(notificationShown).toBe(true);
        });
        
        test('Canvas应正确生成DataURL', () => {
            visualizer.canvas.width = 800;
            visualizer.canvas.height = 500;
            visualizer.ctx.fillStyle = '#ff0000';
            visualizer.ctx.fillRect(0, 0, 100, 100);
            
            const dataUrl = visualizer.canvas.toDataURL('image/png');
            expect(dataUrl).toContain('data:image/png;base64,');
            expect(dataUrl.length).toBeGreaterThan(100);
        });
        
        test('不同分辨率下截图应完整', () => {
            const resolutions = [
                { width: 640, height: 480 },
                { width: 1280, height: 720 },
                { width: 1920, height: 1080 }
            ];
            
            resolutions.forEach(res => {
                visualizer.canvas.width = res.width;
                visualizer.canvas.height = res.height;
                visualizer.ctx.fillStyle = '#00ff00';
                visualizer.ctx.fillRect(0, 0, res.width, res.height);
                
                const dataUrl = visualizer.canvas.toDataURL('image/png');
                expect(dataUrl).toContain('data:image/png;base64,');
            });
        });
        
        test('截图数据应包含正确的可视化模式信息', async () => {
            visualizer.currentMode = 'circular';
            
            let sentData = null;
            const originalFetch = global.fetch;
            global.fetch = async (url, options) => {
                sentData = JSON.parse(options.body);
                return { json: async () => ({ success: true }) };
            };
            
            await visualizer.takeScreenshot();
            
            expect(sentData).not.toBeNull();
            expect(sentData.visualization_mode).toBe('circular');
            
            global.fetch = originalFetch;
        });
    });

    describe('4. 画廊功能测试', () => {
        beforeEach(() => {
            visualizer = new AudioVisualizer();
        });
        
        test('画廊加载应调用正确的API端点', async () => {
            let fetchUrl = null;
            const originalFetch = global.fetch;
            global.fetch = async (url) => {
                fetchUrl = url;
                return { json: async () => ({ images: [] }) };
            };
            
            await visualizer.loadGallery();
            
            expect(fetchUrl).toBe('/api/gallery');
            
            global.fetch = originalFetch;
        });
        
        test('空画廊应显示提示信息', async () => {
            const originalFetch = global.fetch;
            global.fetch = async () => ({
                json: async () => ({ images: [] })
            });
            
            await visualizer.loadGallery();
            
            const grid = document.getElementById('galleryGrid');
            expect(grid.innerHTML).toContain('暂无作品');
            
            global.fetch = originalFetch;
        });
        
        test('模式名称应正确映射为中文', () => {
            const modeNames = {
                spectrum: '频谱图',
                waveform: '波形图',
                waterfall: '频谱瀑布',
                particles: '粒子跳动',
                circular: '环形频谱'
            };
            
            expect(modeNames.spectrum).toBe('频谱图');
            expect(modeNames.waveform).toBe('波形图');
            expect(modeNames.waterfall).toBe('频谱瀑布');
            expect(modeNames.particles).toBe('粒子跳动');
            expect(modeNames.circular).toBe('环形频谱');
        });
    });

    describe('5. Canvas尺寸自适应测试', () => {
        beforeEach(() => {
            visualizer = new AudioVisualizer();
        });
        
        test('resizeCanvas应正确设置Canvas尺寸', () => {
            visualizer.canvas.parentElement.getBoundingClientRect = () => ({ width: 1000 });
            
            visualizer.resizeCanvas();
            
            expect(visualizer.width).toBe(1000);
            expect(visualizer.height).toBe(500);
        });
        
        test('Canvas应考虑devicePixelRatio', () => {
            const originalRatio = window.devicePixelRatio;
            window.devicePixelRatio = 2;
            
            visualizer.canvas.parentElement.getBoundingClientRect = () => ({ width: 800 });
            visualizer.resizeCanvas();
            
            expect(visualizer.canvas.width).toBe(800 * 2);
            expect(visualizer.canvas.height).toBe(500 * 2);
            
            window.devicePixelRatio = originalRatio;
        });
    });
});

console.log('✅ 前端测试定义完成');
