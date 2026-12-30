var WidgetMetadata = {
  id: "custom.danmaku.widget",
  title: "自定义弹幕模组",
  description: "支持自定义弹幕接口查询与时间轴返回（含内置测试回退）",
  author: "BOBOLAOSHIV587",
  site: "https://github.com/BOBOLAOSHIV587/zTest",
  version: "1.0.0",
  requiredVersion: "0.0.1",
  modules: [
    {
      title: "弹幕搜索",
      description: "按片名/TMDB ID 搜索可用弹幕源",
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
        },
        {
          name: "apiBase",
          title: "弹幕接口地址（可选）",
          type: "input",
          value: ""
        }
      ]
    },
    {
      title: "获取弹幕",
      description: "根据弹幕源 ID 与集数拉取弹幕列表",
      type: "danmu",
      functionName: "getDanmu",
      params: [
        {
          name: "episodeId",
          title: "剧集/弹幕 ID",
          type: "input",
          value: ""
        },
        {
          name: "apiBase",
          title: "弹幕接口地址（可选）",
          type: "input",
          value: ""
        }
      ]
    }
  ]
};

function normalizeBaseUrl(url) {
  if (!url) return "";
  return String(url).trim().replace(/\/+$/, "");
}

async function safeHttpGet(url) {
  if (typeof Widget !== "undefined" && typeof Widget.httpGet === "function") {
    return await Widget.httpGet(url);
  }
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error("HTTP " + resp.status);
  }
  const text = await resp.text();
  return { data: text };
}

function parseJsonSafe(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  try {
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

async function searchDanmu(params = {}) {
  const title = (params.title || "").trim();
  const tmdbId = (params.tmdbId || "").trim();
  const base = normalizeBaseUrl(params.apiBase);

  if (base) {
    try {
      const query = encodeURIComponent(title || tmdbId || "");
      const res = await safeHttpGet(`${base}/search?keyword=${query}&tmdbId=${encodeURIComponent(tmdbId)}`); const json = parseJsonSafe(res && (res.data ?? res)); const list = Array.isArray(json) ? json : (json && (json.data \vert{}\vert{} json.list \vert{}\vert{} json.animes)) \vert{}\vert{} []; if (list.length > 0) { return list.map((item, idx) => ({ id: String(item.id ?? item.episodeId ?? idx + 1), title: String(item.title ?? item.name ?? title ?? `弹幕源 ${idx + 1}`),
          episodeCount: Number(item.episodeCount ?? item.episodes?.length ?? 1) || 1
        }));
      }
    } catch (_) {
      // 网络或接口异常时回退到内置测试项，避免整体报错
    }
  }

  return [
    {
      id: tmdbId ? `demo_${tmdbId}_1` : "demo_1", title: title ? `${title}（测试弹幕源）` : "测试弹幕源",
      episodeCount: 1
    }
  ];
}

async function getDanmu(params = {}) {
  const episodeId = String(params.episodeId || "demo_1").trim();
  const base = normalizeBaseUrl(params.apiBase);

  if (base && !episodeId.startsWith("demo_")) {
    try {
      const res = await safeHttpGet(`${base}/comment/${encodeURIComponent(episodeId)}`);
      const json = parseJsonSafe(res && (res.data ?? res));
      const comments = Array.isArray(json)
        ? json
        : (json && (json.comments || json.danmaku || json.data)) || [];

      if (comments.length > 0) {
        return comments.map((c, i) => ({
          id: String(c.id ?? i + 1),
          time: Number(c.time ?? c.p ?? 0) || 0,
          mode: Number(c.mode ?? 1) || 1,
          color: c.color || "#FFFFFF",
          text: String(c.text ?? c.m ?? "")
        })).filter((item) => item.text.length > 0);
      }
    } catch (_) {
      // 回退到示例弹幕
    }
  }

  return [
    { id: "1", time: 2, mode: 1, color: "#FFD166", text: "Forward 弹幕模组导入成功" },
    { id: "2", time: 6, mode: 5, color: "#FF6B6B", text: "当前为测试弹幕数据" }
  ];
}
