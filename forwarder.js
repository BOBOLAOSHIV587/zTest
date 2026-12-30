/**
 * Forward Danmaku Plugin (Zero-dependency, Canvas-based)
 * 适用于视频容器叠加层、直播流时间轴同步与手动发送弹幕
 */
export class ForwardDanmaku {
  /**
   * @param {HTMLElement} container 挂载容器（通常与视频播放器同级且 relative 定位）
   * @param {Object} options
   */
  constructor(container, options = {}) {
    if (!(container instanceof HTMLElement)) {
      throw new Error('ForwardDanmaku: container must be a valid HTMLElement');
    }

    this.container = container;
    this.config = {
      speed: 120,           // 像素/秒
      fontSize: 22,          // 基础字号(px)
      fontFamily: '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
      opacity: 0.9,          // 0 ~ 1
      trackHeight: 34,       // 轨道高度(px)
      maxTracks: 0,          // 0 表示按容器高度自动计算
      gap: 28,               // 同轨道相邻弹幕最小间距(px)
      strokeColor: 'rgba(0, 0, 0, 0.78)',
      strokeWidth: 3,
      paused: false,
      ...options,
    };

    this.items = [];         // 活跃弹幕列表
    this.queue = [];         // 待发射队列
    this.tracks = [];        // 轨道最后一条弹幕的释放时间戳/状态
    this.rafId = null;
    this.lastTime = 0;
    this.destroyed = false;

    this._initCanvas();
    this._bindResize();
    this.start();
  }

  _initCanvas() {
    const computedPos = getComputedStyle(this.container).position;
    if (computedPos === 'static') {
      this.container.style.position = 'relative';
    }

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'forward-danmaku-layer';
    Object.assign(this.canvas.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      zIndex: '20',
    });

    this.ctx = this.canvas.getContext('2d');
    this.container.appendChild(this.canvas);
    this.resize();
  }

  _bindResize() {
    this._onResize = () => this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(this._onResize);
      this._ro.observe(this.container);
    } else {
      window.addEventListener('resize', this._onResize);
    }
  }

  resize() {
    if (this.destroyed) return;
    const rect = this.container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));

    this.width = width;
    this.height = height;
    this.canvas.width = Math.floor(width * dpr);
    this.canvas.height = Math.floor(height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const autoTracks = Math.max(1, Math.floor(height / this.config.trackHeight));
    const trackCount = this.config.maxTracks > 0
      ? Math.min(this.config.maxTracks, autoTracks)
      : autoTracks;

    this.tracks = Array.from({ length: trackCount }, () => ({ busyUntilX: 0 }));
  }

  /**
   * 发送或入队一条弹幕
   * @param {Object} danmaku
   * @param {string} danmaku.text
   * @param {string} [danmaku.color='#ffffff']
   * @param {number} [danmaku.size]
   * @param {'scroll'|'top'|'bottom'} [danmaku.mode='scroll']
   * @param {boolean} [danmaku.isSelf=false]
   */
  send(danmaku) {
    if (this.destroyed || !danmaku || !danmaku.text) return;
    this.queue.push({
      text: String(danmaku.text).slice(0, 120),
      color: danmaku.color || '#ffffff',
      size: danmaku.size || this.config.fontSize,
      mode: danmaku.mode || 'scroll',
      isSelf: Boolean(danmaku.isSelf),
      createdAt: performance.now(),
    });
  }

  /**
   * 批量导入时间轴弹幕（例如从字幕/评论接口拉取）
   * @param {Array<{time: number, text: string, color?: string, mode?: string}>} list
   */
  loadTimeline(list = []) {
    this.timeline = [...list].sort((a, b) => a.time - b.time);
    this._cursor = 0;
  }

  /**
   * 播放器时间同步：传入当前播放秒数
   * @param {number} currentTimeSec
   */
  syncTime(currentTimeSec) {
    if (!this.timeline || !this.timeline.length) return;
    if (currentTimeSec < (this._lastSyncTime ?? 0) - 1) {
      // 用户发生回退 seek，重置游标
      this._cursor = 0;
    }
    this._lastSyncTime = currentTimeSec;

    while (
      this._cursor < this.timeline.length &&
      this.timeline[this._cursor].time <= currentTimeSec
    ) {
      const item = this.timeline[this._cursor++];
      if (currentTimeSec - item.time <= 1.5) {
        this.send(item);
      }
    }
  }

  setConfig(partial = {}) {
    Object.assign(this.config, partial);
    this.resize();
  }

  pause() {
    this.config.paused = true;
  }

  resume() {
    this.config.paused = false;
    this.lastTime = performance.now();
  }

  clear() {
    this.queue = [];
    this.items = [];
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  start() {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (this.destroyed) return;
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;

      if (!this.config.paused) {
        this._drainQueue();
        this._update(dt, now);
        this._render();
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  _measureText(text, size) {
    this.ctx.save();
    this.ctx.font = `600 ${size}px ${this.config.fontFamily}`;
    const width = this.ctx.measureText(text).width;
    this.ctx.restore();
    return width;
  }

  _pickTrack(textWidth) {
    const count = this.tracks.length;
    for (let i = 0; i < count; i++) {
      const track = this.tracks[i];
      // 轨道右侧留出足够空间才发射，避免重叠
      if (track.busyUntilX <= this.width - this.config.gap) {
        track.busyUntilX = this.width + textWidth;
        return i;
      }
    }
    return -1;
  }

  _drainQueue() {
    while (this.queue.length > 0) {
      const raw = this.queue[0];
      const width = this._measureText(raw.text, raw.size);

      if (raw.mode === 'top' || raw.mode === 'bottom') {
        this.queue.shift();
        this.items.push({
          ...raw,
          width,
          x: (this.width - width) / 2,
          y: raw.mode === 'top' ? 16 : this.height - raw.size - 16,
          vx: 0,
          ttl: 4.0,
        });
        continue;
      }

      const trackIndex = this._pickTrack(width);
      if (trackIndex === -1) break; // 当前所有轨道都满，留在队列等待

      this.queue.shift();
      const speedFactor = Math.min(1.4, Math.max(0.85, width / 220));
      this.items.push({
        ...raw,
        width,
        trackIndex,
        x: this.width + 4,
        y: trackIndex * this.config.trackHeight + 6,
        vx: this.config.speed * speedFactor,
        ttl: Infinity,
      });
    }
  }

  _update(dt) {
    // 更新轨道占用水位
    for (const track of this.tracks) {
      if (track.busyUntilX > 0) {
        track.busyUntilX = Math.max(0, track.busyUntilX - this.config.speed * dt);
      }
    }

    const nextItems = [];
    for (const item of this.items) {
      if (item.mode === 'scroll') {
        item.x -= item.vx * dt;
        if (item.x + item.width > -20) {
          nextItems.push(item);
        }
      } else {
        item.ttl -= dt;
        if (item.ttl > 0) {
          nextItems.push(item);
        }
      }
    }
    this.items = nextItems;
  }

  _render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.globalAlpha = this.config.opacity;
    ctx.textBaseline = 'top';

    for (const item of this.items) {
      ctx.font = `600 ${item.size}px ${this.config.fontFamily}`;

      if (this.config.strokeWidth > 0) {
        ctx.lineWidth = this.config.strokeWidth;
        ctx.strokeStyle = this.config.strokeColor;
        ctx.strokeText(item.text, item.x, item.y);
      }

      ctx.fillStyle = item.color;
      ctx.fillText(item.text, item.x, item.y);

      if (item.isSelf) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(item.x - 4, item.y - 2, item.width + 8, item.size + 6);
      }
    }

    ctx.restore();
  }

  destroy() {
    this.destroyed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this._ro) this._ro.disconnect();
    else if (this._onResize) window.removeEventListener('resize', this._onResize);
    this.canvas?.remove();
  }
}
