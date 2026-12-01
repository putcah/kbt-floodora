const deedOrigins = new Set([
  "https://floodora-balikpapan.deed.page",
  "https://floodora-balikpapan-itk.deed.page",
]);
const visitorId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const adminPagePath = "/kelola-survei";
const adminApiPath = "/api/purchase-survey/manage";
const adminHeaders = {"Cache-Control": "private, no-store", "X-Robots-Tag": "noindex"};
const adminPageSize = 50;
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

function adminAccess(request, env) {
  const userId = request.headers.get("oai-authenticated-user-id");
  const email = request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  if (!userId || !email) return 401;
  return email === env.SURVEY_ADMIN_EMAIL?.trim().toLowerCase() ? 200 : 403;
}

async function manageSurvey(request, env, url) {
  const json = (data, status = 200) => Response.json(data, {status, headers: adminHeaders});
  const access = adminAccess(request, env);
  if (access !== 200) return json({error: "Access denied"}, access);

  try {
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
      return new Response(null, {status: 405, headers: {...adminHeaders, Allow: "GET, POST"}});
    }
    if (request.headers.get("Origin") !== url.origin) return json({error: "Origin not allowed"}, 403);
    if (!(request.headers.get("Content-Type") ?? "").startsWith("application/json")) {
      return json({error: "Expected JSON"}, 415);
    }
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
    if (pathname === adminApiPath) return manageSurvey(request, env, url);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, {status: 405, headers: {Allow: "GET, HEAD"}});
    }

    if (pathname === adminPagePath || Object.hasOwn(adminAssets, pathname)) {
      const access = adminAccess(request, env);
      if (access === 401 && pathname === adminPagePath) {
        const location = "/signin-with-chatgpt?return_to=" + encodeURIComponent(adminPagePath);
        return new Response(null, {status: 302, headers: {...adminHeaders, Location: location}});
      }
      if (access !== 200) {
        const message = "Gunakan akun pemilik Floodora untuk membuka halaman pengelola.";
        return new Response(request.method === "HEAD" ? null : message, {
          status: access, headers: {...adminHeaders, "Content-Type": "text/plain; charset=utf-8"},
        });
      }
      const page = pathname === adminPagePath ? adminAssets[adminPagePath + "/index.html"] : adminAssets[pathname];
      return serveAsset(request, page, adminHeaders);
    }

    const path = pathname === "/" ? "/index.html" : pathname;
    if (!Object.hasOwn(assets, path)) return new Response("Halaman tidak ditemukan", {status: 404});

    return serveAsset(request, assets[path], {"Cache-Control": "public, max-age=0, must-revalidate"});
  },
};
