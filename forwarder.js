var WidgetMetadata = {
  id: "custom.danmaku.widget",
  title: "自訂彈幕模組",
  description: "彈幕模組測試腳本",
  author: "BOBOLAOSHIV587",
  site: "https://github.com/BOBOLAOSHIV587/zTest",
  version: "1.0.0",
  requiredVersion: "0.0.1",
  modules: [
    {
      title: "搜尋彈幕",
      description: "依片名或 TMDB ID 搜尋彈幕",
      requiresAuth: false,
      type: "danmu",
      functionName: "searchDanmu",
      params: [
        {
          name: "title",
          title: "片名",
          type: "input",
          value: ""
        },
        {
          name: "tmdbId",
          title: "TMDB ID",
          type: "input",
          value: ""
        }
      ]
    },
    {
      title: "取得彈幕",
      description: "依彈幕 ID 取得彈幕清單",
      requiresAuth: false,
      type: "danmu",
      functionName: "getDanmu",
      params: [
        {
          name: "episodeId",
          title: "劇集/彈幕 ID",
          type: "input",
          value: ""
        }
      ]
    }
  ]
};

async function searchDanmu(params = {}) {
  const title = String(params.title || "").trim();
  const tmdbId = String(params.tmdbId || "").trim();
  return [
    {
      id: tmdbId ? `demo_${tmdbId}_1` : "demo_1",
      title: title ? `${title}（測試彈幕）` : "測試彈幕",
      episodeCount: 1
    }
  ];
}

async function getDanmu(params = {}) {
  return [
    { id: "1", time: 2, mode: 1, color: "#FFD166", text: "Forward 彈幕模組匯入成功" },
    { id: "2", time: 6, mode: 5, color: "#FF6B6B", text: "測試彈幕時間軸" }
  ];
}
