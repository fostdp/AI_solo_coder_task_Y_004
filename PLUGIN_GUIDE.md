# 声音可视化沙盘 - 插件开发指南

## 概述

本项目采用插件式架构，所有可视化效果都以独立插件的形式实现。每个插件封装了自己的渲染逻辑、状态管理和配置，便于扩展和维护。

## 架构设计

### 核心组件

1. **VisualizerPlugin (基类)** - 所有插件的抽象基类，定义统一接口
2. **PluginManager (插件管理器)** - 负责插件注册、生命周期管理、渲染调度
3. **音频数据中枢** - 统一采集和分发音频数据给所有插件

### 目录结构

```
public/plugins/
├── VisualizerPlugin.js    # 插件基类
├── PluginManager.js       # 插件管理器
├── SpectrumPlugin.js      # 频谱图插件
├── WaveformPlugin.js      # 波形图插件
├── WaterfallPlugin.js     # 频谱瀑布插件
├── ParticlesPlugin.js     # 粒子跳动插件
├── CircularPlugin.js      # 环形频谱插件
└── index.js               # 插件注册入口
```

## 开发新插件

### 步骤1: 创建插件类

```javascript
class MyNewVisualizer extends VisualizerPlugin {
    constructor() {
        super();
        this.name = 'my_visualizer';        // 插件唯一标识
        this.displayName = '我的可视化';     // 显示名称
        this.version = '1.0.0';
        this.author = 'Your Name';
        this.description = '描述信息';
        
        // 你的私有状态变量
        this.myData = [];
    }

    // 初始化（可选）
    init(ctx, width, height) {
        super.init(ctx, width, height);
        // 你的初始化逻辑
    }

    // 尺寸变化（可选）
    resize(width, height) {
        super.resize(width, height);
        // 你的尺寸调整逻辑
    }

    // 插件被激活时（可选）
    activate() {
        super.activate();
        // 重置状态等
    }

    // 插件被停用时（可选）
    deactivate() {
        super.deactivate();
        // 清理资源等
    }

    // 核心渲染方法（必须实现）
    render(audioData) {
        const { frequency, timeDomain, bufferLength, timestamp } = audioData;
        const { ctx, width, height } = this;
        
        // 你的渲染逻辑
        // 使用 Canvas 2D API 绘制
    }

    // 获取配置（可选）
    getConfig() {
        return {
            // 返回你的配置项
        };
    }

    // 销毁（可选）
    destroy() {
        super.destroy();
        // 清理资源
    }
}
```

### 步骤2: 注册插件

在 `public/plugins/index.js` 中添加：

```javascript
// 1. 引入你的插件
import MyNewVisualizer from './MyNewVisualizer.js';

// 2. 在 plugins 对象中添加
const plugins = {
    VisualizerPlugin,
    PluginManager,
    SpectrumPlugin,
    // ... 其他插件
    MyNewVisualizer  // 添加你的插件
};

// 3. 在 createPluginManager 中注册
function createPluginManager(canvas) {
    const manager = new PluginManager();
    manager.init(canvas);
    
    // ... 其他插件
    manager.register(new MyNewVisualizer());  // 添加这行
    
    return manager;
}

// 4. 在 createPluginRegistry.availablePlugins 中添加
availablePlugins: [
    // ... 其他插件
    { name: 'my_visualizer', cls: MyNewVisualizer }
]
```

### 步骤3: 在HTML中引入

```html
<script src="plugins/MyNewVisualizer.js"></script>
```

## 音频数据格式

每个插件的 `render` 方法接收统一格式的音频数据：

```javascript
{
    // 频域数据（FFT结果）- 0-255的字节数组
    frequency: Uint8Array,
    
    // 时域数据（波形）- 0-255的字节数组
    timeDomain: Uint8Array,
    
    // 数据长度 = FFT大小 / 2
    bufferLength: number,
    
    // 采样率
    sampleRate: number,
    
    // 当前帧时间戳
    timestamp: number
}
```

## 常用Canvas绘制技巧

### 1. 频谱柱形图

```javascript
render(audioData) {
    const { frequency, bufferLength } = audioData;
    const barWidth = (this.width / bufferLength) * 2.5;
    let x = 0;
    
    for (let i = 0; i < bufferLength; i++) {
        const barHeight = (frequency[i] / 255) * this.height * 0.8;
        const hue = (i / bufferLength) * 360;
        
        this.ctx.fillStyle = `hsl(${hue}, 100%, 50%)`;
        this.ctx.fillRect(x, this.height - barHeight, barWidth - 1, barHeight);
        
        x += barWidth;
    }
}
```

### 2. 波形绘制

```javascript
render(audioData) {
    const { timeDomain, bufferLength } = audioData;
    const sliceWidth = this.width / bufferLength;
    
    this.ctx.lineWidth = 3;
    this.ctx.strokeStyle = '#00d4ff';
    this.ctx.beginPath();
    
    let x = 0;
    for (let i = 0; i < bufferLength; i++) {
        const v = timeDomain[i] / 128.0;
        const y = (v * this.height) / 2;
        
        if (i === 0) {
            this.ctx.moveTo(x, y);
        } else {
            this.ctx.lineTo(x, y);
        }
        
        x += sliceWidth;
    }
    
    this.ctx.stroke();
}
```

### 3. 粒子系统

```javascript
activate() {
    this.particles = [];
}

render(audioData) {
    const avgAmplitude = audioData.frequency.reduce((a, b) => a + b, 0) / audioData.bufferLength;
    
    // 根据音量动态添加粒子
    while (this.particles.length < avgAmplitude / 5 + 10) {
        this.particles.push({
            x: this.width / 2,
            y: this.height / 2,
            vx: (Math.random() - 0.5) * 8,
            vy: (Math.random() - 0.5) * 8,
            size: Math.random() * 5 + 2,
            life: 1,
            hue: Math.random() * 360
        });
    }
    
    // 更新和绘制粒子
    for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        // 更新位置...
        // 绘制粒子...
    }
}
```

## 插件管理器API

### 注册插件

```javascript
manager.register(new MyPlugin());
```

### 激活插件

```javascript
manager.activatePlugin('plugin_name');
```

### 获取插件列表

```javascript
const plugins = manager.getPluginList();
// 返回: [{ name, displayName, version, author, description }, ...]
```

### 停止渲染

```javascript
manager.stopRender();
```

### 清理画布

```javascript
manager.clearCanvas();
```

## 最佳实践

### 1. 性能优化

- **避免在 render 中创建对象**: 尽量复用对象
- **使用离屏 Canvas**: 复杂绘制先在离屏Canvas完成
- **控制绘制频率**: 对于复杂效果，可以适当降低FPS

```javascript
// 帧率控制示例
render(audioData) {
    if (this.frameCount++ % 2 !== 0) return;  // 降频到30FPS
    // 绘制逻辑
}
```

### 2. 状态管理

- 在 `activate()` 中初始化状态
- 在 `deactivate()` 中清理状态
- 避免使用全局变量，所有状态封装在插件类中

### 3. 可配置性

```javascript
class MyPlugin extends VisualizerPlugin {
    constructor() {
        super();
        this.config = {
            color: '#ff0000',
            speed: 1.0,
            density: 0.5
        };
    }
    
    setConfig(config) {
        Object.assign(this.config, config);
    }
    
    getConfig() {
        return { ...this.config };
    }
}
```

### 4. 错误处理

```javascript
render(audioData) {
    try {
        // 绘制逻辑
    } catch (error) {
        console.error('渲染出错:', error);
        // 降级处理
    }
}
```

## 完整示例模板

```javascript
class ExamplePlugin extends VisualizerPlugin {
    constructor() {
        super();
        this.name = 'example';
        this.displayName = '示例插件';
        this.version = '1.0.0';
        this.author = 'Developer';
        this.description = '一个完整的插件示例';
        
        this.particles = [];
        this.lastUpdate = 0;
    }

    init(ctx, width, height) {
        super.init(ctx, width, height);
        console.log('插件已初始化');
    }

    resize(width, height) {
        super.resize(width, height);
        // 重新计算依赖尺寸的参数
    }

    activate() {
        super.activate();
        this.particles = [];
        console.log('插件已激活');
    }

    deactivate() {
        super.deactivate();
        this.particles = [];
        console.log('插件已停用');
    }

    render(audioData) {
        const { frequency, timeDomain, bufferLength } = audioData;
        
        // 你的渲染逻辑
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // ... 绘制内容
    }

    destroy() {
        super.destroy();
        this.particles = null;
    }
}
```

## 常见问题

### Q: 如何访问全局配置？
A: 通过插件的构造函数传入，或使用 `getConfig()` / `setConfig()` 方法

### Q: 插件之间如何通信？
A: 通过 PluginManager 的事件系统，或者使用全局事件总线

### Q: 如何调试插件？
A: 在浏览器开发者工具中，使用 `console.log` 输出调试信息，或者使用断点调试

### Q: 可以使用WebGL吗？
A: 可以，在 `init()` 中获取 WebGL 上下文，然后在 `render()` 中绘制

## 贡献

欢迎提交新的可视化插件！请确保：
1. 继承自 VisualizerPlugin 基类
2. 实现必要的 render 方法
3. 包含完整的元信息（name, displayName, version, author, description）
4. 添加适当的注释说明
