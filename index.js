const axios = require('axios');
const DanmuForwarder = require('./forwarder');

/**
 * 哔哩哔哩直播弹幕模块
 */
class BiliDanmu {
    constructor(roomId, forwarder) {
        this.roomId = roomId;
        this.forwarder = forwarder;
    }

    async getRealRoomId() {
        try {
            const url = `https://api.live.bilibili.com/room/v1/Room/room_init?id=${this.roomId}`;
            const res = await axios.get(url);
            if (res.data && res.data.code === 0) {
                return res.data.data.room_id;
            }
        } catch (e) {
            console.error(`[Bilibili] 获取真实房间号异常: ${e.message}`);
        }
        return this.roomId;
    }

    async start() {
        console.log(`[Bilibili] 启动弹幕监听，原始房间号: ${this.roomId}`);
        const realRoomId = await this.getRealRoomId();
        const apiUrl = `https://api.live.bilibili.com/xlive/web-room/v1/feed/getDanmuList?room_id=${realRoomId}`;

        while (true) {
            try {
                const res = await axios.get(apiUrl, {
                    headers: { 'User-Agent': 'Mozilla/5.0' }
                });
                
                if (res.data && res.data.code === 0) {
                    const roomDanmus = res.data.data?.room || [];
                    for (const item of roomDanmus) {
                        const user = item.nickname || '未知用户';
                        const text = item.text || '';
                        await this.forwarder.forward('Bilibili', user, text);
                    }
                }
            } catch (e) {
                console.error(`[Bilibili] 弹幕获取异常: ${e.message}`);
            }

            // 轮询间隔 3 秒
            await new Promise(resolve => setTimeout(resolve, 3000));
        }
    }
}

/**
 * 爱奇艺剧集弹幕模块
 */
class IqiyiDanmu {
    constructor(tvId, forwarder) {
        this.tvId = tvId;
        this.forwarder = forwarder;
    }

    async start() {
        console.log(`[Iqiyi] 启动剧集弹幕监听，tv_id: ${this.tvId}`);
        const subFolder = this.tvId.slice(-4);
        const apiUrl = `https://cm.iqiyi.com/bullet/${subFolder}/${this.tvId}/bullet_${this.tvId}_300_1.json`;

        while (true) {
            try {
                const res = await axios.get(apiUrl, {
                    headers: { 'User-Agent': 'Mozilla/5.0' }
                });
                if (res.status === 200) {
                    // 预留爱奇艺弹幕数据解析位置
                }
            } catch (e) {
                console.error(`[Iqiyi] 弹幕获取异常: ${e.message}`);
            }

            // 轮询间隔 5 秒
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    }
}

async function main() {
    // 初始化转发器：支持控制台输出、本地日志备份、Webhook 推送
    const forwarder = new DanmuForwarder(
        null,               // 可填入 Webhook URL，例如 "https://your-api.com/webhook"
        'danmu_node.log'    // 本地备份日志文件名
    );

    // 注册任务
    const bili = new BiliDanmu(23058, forwarder);
    const iqiyi = new IqiyiDanmu('1234567800', forwarder);

    // 并发运行
    await Promise.all([
        bili.start(),
        iqiyi.start()
    ]);
}

main().catch(err => {
    console.error("程序运行出错:", err);
});