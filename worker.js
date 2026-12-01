const adminOrigin = "https://floodora-balikpapan-itk.deed.page";
const deedOrigins = new Set([
  "https://floodora-balikpapan.deed.page",
  adminOrigin,
]);
const visitorId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const adminPagePath = "/kelola-survei";
const adminApiPath = "/api/purchase-survey/manage";
const adminSessionPath = adminApiPath + "/session";
const adminHeaders = {"Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", Vary: "Origin"};
const adminPageSize = 50;
const sessionDuration = 60 * 60 * 1000;
const hex256 = /^[a-f0-9]{64}$/;
const utf8 = new TextEncoder();
const voteQuery = `
  INSERT INTO survey_responses (visitor_id, answer, nickname, submitted_at) VALUES (?, ?, ?, ?)
  ON CONFLICT (visitor_id) DO NOTHING
`;
const resultsQuery = `
  SELECT count(CASE WHEN answer = 'iya' THEN 1 END) AS iya,
         count(CASE WHEN answer = 'tidak' THEN 1 END) AS tidak
  FROM survey_responses
  WHERE excluded = 0
`;
const manageListQuery = `
  SELECT rowid AS cursor, visitor_id AS id, answer, nickname, submitted_at AS submittedAt, excluded
  FROM survey_responses
  WHERE rowid < ?
  ORDER BY rowid DESC
  LIMIT ?
`;

async function survey(request, db, siteOrigin) {
  const origin = request.headers.get("Origin");
  const isDeedSite = deedOrigins.has(origin);
  const headers = {"Cache-Control": "no-store", Vary: "Origin"};
  const json = (body, status = 200) => Response.json(body, {status, headers});

  if (origin && origin !== siteOrigin && !isDeedSite) {
    return json({error: "Origin not allowed"}, 403);
  }
  if (isDeedSite) headers["Access-Control-Allow-Origin"] = origin;

  if (request.method === "OPTIONS" && isDeedSite) {
    return new Response(null, {
      status: 204,
      headers: {...headers, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type"},
    });
  }

  try {
    if (request.method === "GET") return json(await db.prepare(resultsQuery).first());
    if (request.method !== "POST") {
      headers.Allow = "GET, POST, OPTIONS";
      return json({error: "Method not allowed"}, 405);
    }
    if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) {
      return json({error: "Expected JSON"}, 415);
    }

    const input = await request.json().catch(() => null);
    if (typeof input?.id !== "string" || !visitorId.test(input.id)
        || (input.answer !== "iya" && input.answer !== "tidak")
        || (input.nickname != null && (typeof input.nickname !== "string" || input.nickname.length > 60))) {
      return json({error: "Invalid response"}, 400);
    }
    const nickname = input.nickname?.trim().normalize("NFC") || null;
    await db.prepare(voteQuery).bind(input.id, input.answer, nickname, Date.now()).run();
    return json({ok: true});
  } catch (error) {
    console.error("Floodora survey storage failed", error.message);
    return json({error: "Survey unavailable"}, 503);
  }
}

function hex(bytes) {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function sessionHash(token) {
  return hex(await crypto.subtle.digest("SHA-256", utf8.encode(token)));
}

function acceptsJson(request) {
  return request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() === "application/json";
}

async function createAdminSession(request, env, json) {
  if (!hex256.test(env.SURVEY_ADMIN_CODE_PROOF ?? "")) return json({error: "Sign-in unavailable"}, 503);
  if (!acceptsJson(request)) return json({error: "Expected JSON"}, 415);
  const input = await request.json().catch(() => null);
  const code = typeof input?.code === "string" && input.code.length <= 64
    ? input.code.replace(/[\s-]/g, "").toUpperCase()
    : "";
  if (!/^[A-F0-9]{32}$/.test(code)) return json({error: "Invalid access code"}, 401);

  const proof = Uint8Array.from(env.SURVEY_ADMIN_CODE_PROOF.match(/../g), byte => Number.parseInt(byte, 16));
  const key = await crypto.subtle.importKey("raw", utf8.encode("floodora-admin-access-verifier-v1"),
    {name: "HMAC", hash: "SHA-256"}, false, ["verify"]);
  if (!await crypto.subtle.verify("HMAC", key, proof, utf8.encode(code))) {
    return json({error: "Invalid access code"}, 401);
  }

  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM survey_admin_sessions WHERE expires_at <= ?").bind(now),
    env.DB.prepare("INSERT INTO survey_admin_sessions (token_hash, expires_at) VALUES (?, ?)")
      .bind(await sessionHash(token), now + sessionDuration),
  ]);
  return json({token});
}

async function activeAdminSession(request, db) {
  const token = request.headers.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token) return null;
  const hash = await sessionHash(token);
  const session = await db.prepare("SELECT 1 FROM survey_admin_sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(hash, Date.now()).first();
  return session ? hash : null;
}

async function manageSurvey(request, env, url) {
  const origin = request.headers.get("Origin");
  const allowedOrigin = origin === adminOrigin || origin === url.origin;
  const headers = {...adminHeaders};
  if (origin === adminOrigin) headers["Access-Control-Allow-Origin"] = adminOrigin;
  const json = (data, status = 200) => Response.json(data, {status, headers});
  if (origin && !allowedOrigin) return json({error: "Origin not allowed"}, 403);
  if (request.method === "OPTIONS" && origin === adminOrigin) {
    return new Response(null, {status: 204, headers: {
      ...headers,
      "Access-Control-Allow-Methods": "GET, POST, DELETE",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
    }});
  }
  if (request.method !== "GET" && !allowedOrigin) return json({error: "Origin required"}, 403);

  try {
    const isSessionRoute = url.pathname === adminSessionPath;
    if (isSessionRoute && request.method === "POST") return await createAdminSession(request, env, json);
    const session = await activeAdminSession(request, env.DB);
    if (!session) return json({error: "Access denied"}, 401);
    if (isSessionRoute) {
      if (request.method !== "DELETE") return json({error: "Method not allowed"}, 405);
      await env.DB.prepare("DELETE FROM survey_admin_sessions WHERE token_hash = ?").bind(session).run();
      return new Response(null, {status: 204, headers});
    }

    if (request.method === "GET") {
      const before = Number(url.searchParams.get("before") ?? Number.MAX_SAFE_INTEGER);
      if (!Number.isSafeInteger(before) || before < 1) return json({error: "Invalid page"}, 400);
      const {results} = await env.DB.prepare(manageListQuery).bind(before, adminPageSize + 1).all();
      const page = results.slice(0, adminPageSize);
      return json({
        next: results.length > adminPageSize ? page.at(-1).cursor : null,
        rows: page.map(({id, answer, nickname, submittedAt, excluded}) =>
          ({id, answer, nickname, submittedAt, excluded: Boolean(excluded)})),
      });
    }
    if (request.method !== "POST") {
      return new Response(null, {status: 405, headers: {...headers, Allow: "GET, POST"}});
    }
    if (!acceptsJson(request)) return json({error: "Expected JSON"}, 415);
    const input = await request.json().catch(() => null);
    if (typeof input?.id !== "string" || !visitorId.test(input.id) || typeof input.excluded !== "boolean") {
      return json({error: "Invalid response"}, 400);
    }
    const update = await env.DB.prepare("UPDATE survey_responses SET excluded = ? WHERE visitor_id = ?")
      .bind(Number(input.excluded), input.id).run();
    if (!update.meta.changes) return json({error: "Response not found"}, 404);
    return json({excluded: input.excluded});
  } catch (error) {
    console.error("Floodora survey management failed", error.message);
    return json({error: "Survey unavailable"}, 503);
  }
}

function serveAsset(request, asset, headers) {
  const bytes = request.method === "HEAD" ? null : Uint8Array.from(atob(asset.body), byte => byte.charCodeAt(0));
  return new Response(bytes, {
    headers: {...headers, "Content-Type": asset.type, "X-Content-Type-Options": "nosniff"},
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const {pathname, origin} = url;
    if (pathname === "/api/purchase-survey") return survey(request, env.DB, origin);
    if (pathname === adminApiPath || pathname === adminSessionPath) return manageSurvey(request, env, url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, {status: 405, headers: {Allow: "GET, HEAD"}});
    }

    if (pathname === adminPagePath) return new Response(null, {
      status: 302, headers: {...adminHeaders, Location: adminOrigin + "/kelola-survei.html"},
    });

    const path = pathname === "/" ? "/index.html" : pathname;
    if (!Object.hasOwn(assets, path)) return new Response("Halaman tidak ditemukan", {status: 404});

    return serveAsset(request, assets[path], {"Cache-Control": "public, max-age=0, must-revalidate"});
  },
};
