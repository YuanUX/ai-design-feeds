export default {
  async fetch() {
    return new Response("AI Design Feeds Scheduler OK ✅", { status: 200 });
  },

  async scheduled(controller, env, ctx) {
    // 1. Trigger Pages deploy
    const deployHook = env.DEPLOY_HOOK_URL;
    if (deployHook) {
      try {
        const res = await fetch(deployHook, { method: "POST" });
        if (res.ok) {
          console.log("✅ Triggered redeploy:", res.status);
        } else {
          console.error("❌ Deploy hook failed:", res.status, await res.text());
        }
      } catch (err) {
        console.error("❌ Deploy hook error:", err);
      }
    }

    // 2. Refresh the KV article cache
    const cacheUrl = env.CACHE_REFRESH_URL;
    const cacheToken = env.CACHE_REFRESH_TOKEN;
    if (cacheUrl && cacheToken) {
      try {
        const res = await fetch(`${cacheUrl}?token=${cacheToken}`, { method: "POST" });
        if (res.ok) {
          console.log("✅ Cache refreshed:", res.status);
        } else {
          console.error("❌ Cache refresh failed:", res.status, await res.text());
        }
      } catch (err) {
        console.error("❌ Cache refresh error:", err);
      }
    }
  },
};
