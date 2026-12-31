import { GameRoom } from './game-room.mjs'

export { GameRoom }

const LOBBY_NAME = 'party-lobby-v1'
const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store'
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS })
}

function lobbyStub(env) {
  return env.GAME_ROOM.get(env.GAME_ROOM.idFromName(LOBBY_NAME))
}

async function readStats(env) {
  const res = await lobbyStub(env).fetch('https://game-room.internal/__stats')
  if (!res.ok) throw new Error(`stats request failed: ${res.status}`)
  const body = await res.json()
  return body.stats
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const { pathname } = url

    if (pathname === '/api/health') {
      try {
        const stats = await readStats(env)
        return json({ ok: true, service: 'party-games', time: new Date().toISOString(), stats })
      } catch (err) {
        console.error('[health] failed:', err && err.stack ? err.stack : err)
        return json({ ok: false, message: 'service unavailable' }, 503)
      }
    }

    if (pathname === '/api/stats') {
      try {
        return json({ ok: true, stats: await readStats(env) })
      } catch (err) {
        console.error('[stats] failed:', err && err.stack ? err.stack : err)
        return json({ ok: false, message: 'service unavailable' }, 503)
      }
    }

    if (pathname === '/ws') {
      if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') {
        return json({ ok: false, code: 'UPGRADE_REQUIRED', message: 'WebSocket upgrade required' }, 426)
      }
      return lobbyStub(env).fetch(request)
    }

    if (pathname.startsWith('/api/')) {
      return json({ ok: false, message: 'not found' }, 404)
    }

    // 静态资源（Vue/uni-app 构建产物）由 Workers Static Assets 直接托管；
    // not_found_handling = single-page-application 会兜底到 index.html。
    return env.ASSETS.fetch(request)
  }
}
