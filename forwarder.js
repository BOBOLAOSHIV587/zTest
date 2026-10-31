const fs = require('fs');
const axios = require('axios');

class DanmuForwarder {
    /**
     * 弹幕转发器，支持分发到控制台、本地文件、Webhook 等
     * @param {string|null} webhookUrl 第三方 Webhook 地址
     * @param {string|null} outputFile 本地日志备份文件路径
     */
    constructor(webhookUrl = null, outputFile = null) {
        this.webhookUrl = webhookUrl;
        this.outputFile = outputFile;
    }

    /**
     * 处理并转发弹幕
     * @param {string} platform 平台名称 (Bilibili / Iqiyi)
     * @param {string} user 用户名
     * @param {string} content 弹幕内容
     * @param {number} timeOffset 视频时间戳偏移 (秒)
     */
    async forward(platform, user, content, timeOffset = 0) {
        const message = {
            platform,
            user,
            content,
            time_offset: timeOffset,
            timestamp: new Date().toISOString()
        };

        // 1. 默认输出到控制台
        console.log(`[${platform}] (${user}): ${content}`);

        // 2. 如果指定了本地文件，追加写入
        if (this.outputFile) {
            try {
                fs.appendFileSync(this.outputFile, JSON.stringify(message) + '\n', 'utf-8');
            } catch (err) {
                console.error(`写入文件失败: ${err.message}`);
            }
        }

        // 3. 如果配置了 Webhook，异步发送 HTTP 请求
        if (this.webhookUrl) {
            try {
                await axios.post(this.webhookUrl, message, { timeout: 5000 });
            } catch (err) {
                console.error(`Webhook 转发失败: ${err.message}`);
            }
        }
    }
}

module.exports = DanmuForwarder;